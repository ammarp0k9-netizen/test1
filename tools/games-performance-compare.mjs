import { resolve } from 'node:path';
import {browser} from './games-browser-harness.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
const [root=resolve(import.meta.dirname,'..'),baselineRoot,label='paired',out=resolve(root,'reports/games-performance')]=process.argv.slice(2);
if(!baselineRoot)throw Error('Usage: node tools/games-performance-compare.mjs <candidate root> <baseline root> [label] [output]');await mkdir(out,{recursive:true});
const app=await browser(root,{remoteStyles:false,baselineRoot});const results=[];
try {
 await app.send('Page.navigate',{url:app.url+'/__games_fixture.html'});
 await app.until(()=>document.readyState==='complete');
 await app.send('Runtime.evaluate',{expression:await readFile(baselineRoot+'/js/runner-engine.js','utf8')});
 await app.send('Runtime.evaluate',{expression:await readFile(baselineRoot+'/js/runner-renderer.js','utf8')});
 await app.run(()=>{window.beforeRunner=LootLinguaRunnerRenderer});
 for(const file of ['runner-engine.js','runner-maps.js','runner-characters.js','runner-renderer.js']) await app.send('Runtime.evaluate',{expression:await readFile(root+'/js/'+file,'utf8')});
 await app.run(async base=>{window.beforeBots=await import(base+'/__baseline/js/loot-bots-renderer.mjs');window.botsRenderer=await import(base+'/js/loot-bots-renderer.mjs');window.botsEngine=await import(base+'/js/loot-bots-engine.mjs');window.botsArena=await import(base+'/js/loot-bots-arena.mjs');},app.url);
 for(const config of [{id:'desktop',w:1120,h:680,dpr:1,cpu:1},{id:'mobile-4x',w:390,h:700,dpr:2,cpu:4}]) {
  config.nativeResolution=process.env.GAMES_NATIVE_RESOLUTION==='1';await app.viewport(config.w,config.h);await app.send('Emulation.setCPUThrottlingRate',{rate:config.cpu});
  const maps=await app.run(()=>LootLinguaRunnerMaps.maps.map(x=>x.id));
  const scenes=process.env.GAMES_SCENES?.split(',') || [...maps,'forest-tunnel','bots-crowded','bots-boss'];
  for(const scene of scenes)for(let rep=0;rep<3;rep++)for(const version of rep%2?['after','before']:['before','after']){
   await app.run((scene,config,version)=>{
    Object.defineProperty(window,'devicePixelRatio',{configurable:true,value:config.dpr});
    const canvas=document.createElement('canvas');canvas.style.width=config.w+'px';canvas.style.height=config.h+'px';document.body.replaceChildren(canvas);
    const t=performance.now();let renderer,state;
    if(scene.startsWith('bots')){
     const deck=botsEngine.prepareDeck([{word:'journey',meaning:'رحلة'},{word:'harbor',meaning:'ميناء'}]);state=botsEngine.createBattle(deck,()=>.4).state;state.time=100;
     state.enemies=Array.from({length:20},(_,i)=>({x:60+(i%5)*120,y:75+Math.floor(i/5)*110,radius:16,kind:['scout','striker','gunner','tank'][i%4],angle:i*.2,ready:0,hitUntil:i%3===0?101:0,color:'#ff936d',attackAt:0}));
     state.shots=Array.from({length:32},(_,i)=>({x:30+(i*43)%580,y:40+(i*61)%460,dx:.7,dy:.7,hostile:i%3===0,powered:i%5===0}));state.coins=Array.from({length:28},(_,i)=>({x:40+i*19,y:405+(i%4)*15}));state.sparks=Array.from({length:40},(_,i)=>({x:100+i*9,y:120+(i%8)*20,life:.2,color:'#ffd578'}));
     if(scene==='bots-boss'){state.phase='boss';state.boss={id:'siege',form:6,color:'#a991ff',x:320,y:170,radius:34,angle:.4,attack:{fireAt:101,move:'beam',regions:[{kind:'line',x:320,y:170,endX:80,endY:470,radius:15},{kind:'ring',x:320,y:250,radius:110,thickness:8}]}};}
     renderer=(version==='before'?beforeBots:botsRenderer).createRenderer(canvas,botsArena.DEFAULT_ARENA,true);renderer.resize();
    }else{
     state=LootLinguaRunnerEngine.createState([],{random:()=>.4});state.mapId=scene.replace(/-(tunnel|bend|descent)$/,'');state.characterId='explorer';state.elapsed=10000;state.distance=0;
     state.entities=Array.from({length:38},(_,i)=>i<6?{id:i,active:true,kind:'obstacle',obstacleType:['train','wall','overhead','low','duckwall','train'][i],lane:i%3,z:10+i*13,length:18}:{id:i,active:true,kind:'coin',lane:i%3,z:6+(i*5)%90,height:.44});
     if(scene.endsWith('tunnel'))state.mapTunnel={kind:'passage',z:-2,length:92,mapId:'forest',destination:'summit'};
     renderer=(version==='before'?beforeRunner:LootLinguaRunnerRenderer).createRenderer(canvas,{width:config.w,height:config.h,...(config.nativeResolution?{}:{dprCap:1.5})});
    }
    renderer.draw(state);if(scene.endsWith('-bend')||scene.endsWith('-descent')){state.distance=scene.endsWith('-bend')?155:1085;renderer.draw(state)}window.bench={renderer,state,canvas,scene,startup:performance.now()-t,frames:[],costs:[],previous:0};
   },scene,config,version);
   await app.run(async()=>{const b=bench;await new Promise(resolve=>{let i=0;function tick(now){if(b.previous&&i>=30)b.frames.push(now-b.previous);b.previous=now;if(b.scene.startsWith('bots'))b.state.time+=1/60;else{b.state.elapsed+=1000/60;b.state.distance+=.24;}const at=performance.now();b.renderer.draw(b.state);if(i>=30)b.costs.push(performance.now()-at);if(++i<210)requestAnimationFrame(tick);else resolve();}requestAnimationFrame(tick);});});
   const sample=await app.run(()=>{const b=bench;const q=(a,p)=>[...a].sort((a,b)=>a-b)[Math.floor((a.length-1)*p)];return {startup:b.startup,drawP50:q(b.costs,.5),drawP95:q(b.costs,.95),drawP99:q(b.costs,.99),frameP50:q(b.frames,.5),frameP95:q(b.frames,.95),frameP99:q(b.frames,.99),fps:1000/(b.frames.reduce((s,x)=>s+x,0)/b.frames.length),longFrames:b.frames.filter(x=>x>33.5).length,heap:performance.memory?.usedJSHeapSize,canvasPixels:b.canvas.width*b.canvas.height};});
   results.push({config:config.id,scene,version,rep,...sample});
   if(config.id==='desktop'&&rep===2){await app.run(()=>{if(!bench.scene.startsWith('bots')){bench.state.distance=155;bench.renderer.draw(bench.state);}});await app.shot(out+'/'+label+'-'+version+'-'+scene+'.png');}
   await app.run(()=>{bench.renderer.destroy?.();window.bench=null;document.body.replaceChildren();});
   console.log(JSON.stringify(results.at(-1)));
  }
 }
 await writeFile(out+'/'+label+'.json',JSON.stringify({label,results,errors:app.errors,method:'Real Chrome RAF + Canvas2D; fixed scene density and DPR; 30 warm-up and 180 measured frames per run, 3 alternating before/after runs per scene. Fixed quality (governor excluded); native-resolution flag uses each version?s actual DPR ceiling, reported in canvasPixels. CPU throttle is a simulation, not a physical phone.'},null,2));
}finally{app.close();}