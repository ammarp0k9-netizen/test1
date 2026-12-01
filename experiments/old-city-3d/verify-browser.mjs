import assert from 'node:assert/strict';
import {mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {browser} from '../../tools/games-browser-harness.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const output=await mkdtemp(join(tmpdir(),'old-city-check-'));
console.log('Measurements and screenshots',output);
const app=await browser(root,{fixture:false});
const records=[];
async function evaluate(fn,...args){return app.run(fn,...args);}
async function key(code,type='keyDown') {await app.send('Input.dispatchKeyEvent',{type,code,key:code});if(type==='keyDown')await key(code,'keyUp');}
async function swipe(x1,y1,x2,y2){
  for(const [type,x,y] of [['touchStart',x1,y1],['touchMove',x2,y2],['touchEnd',x2,y2]]){
    await app.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:0}]});
  }
}
async function navigate(url){
  await app.send('Page.navigate',{url});
  await app.until(()=>typeof window.oldCityStats==='function');
}
try {
 const version=await app.send('Browser.getVersion');
 const base=app.url+'/experiments/old-city-3d/index.html?stats';
 await app.viewport(1280,720);
 await navigate(base);
 const gpu=await evaluate(()=>{const c=document.querySelector('canvas');const gl=c.getContext('webgl2')||c.getContext('webgl');const ext=gl.getExtension('WEBGL_debug_renderer_info');return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null;});
 await evaluate(()=>{localStorage.setItem('lootlinguaPerformanceMode','turbo');localStorage.setItem('userXP','3781');localStorage.setItem('runnerGuestWallet','proof');});
 await navigate(base+'&new=1');
 assert.equal(await evaluate(()=>document.getElementById('quality').value),'turbo');
 // Test actual keyboard input, impact, pause/restart and touch events independently of the benchmark.
 await evaluate(()=>document.getElementById('primary').click());
 await key('ArrowRight');await key('ArrowUp');
 await app.until(()=>oldCityStats().lane===1 && oldCityStats().y>.15);
 await key('ArrowDown');await app.until(()=>oldCityStats().y===0);
 await key('KeyP');const paused=await evaluate(()=>oldCityStats());assert.equal(paused.mode,'paused');
 await new Promise(r=>setTimeout(r,220));assert.equal(await evaluate(()=>oldCityStats().meters),paused.meters);
 await evaluate(()=>document.getElementById('again').click());
 await app.until(()=>oldCityStats().mode==='over');assert.equal(await evaluate(()=>oldCityStats().hit),'barrier');
 await evaluate(()=>document.getElementById('primary').click());await app.until(()=>oldCityStats().mode==='play' && oldCityStats().meters<5);
 await key('KeyP');
 for(const [label,w,h,mobile,dpr,q,throttle] of [
  ['desktop-stable',1280,720,false,1,'stable',1],
  ['desktop-ultra',1440,900,false,1,'ultra',1],
  ['phone-stable',390,844,true,3,'stable',1],
  ['phone-turbo',320,568,true,2,'turbo',4],
  ['landscape-turbo',844,390,true,2,'turbo',1],
 ]){
   await app.send('Emulation.setCPUThrottlingRate',{rate:throttle});
   await app.send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5});
   await app.send('Emulation.setDeviceMetricsOverride',{width:w,height:h,mobile,deviceScaleFactor:dpr});
   await navigate(base+'&case='+label);
   await evaluate(q=>{const s=document.getElementById('quality');s.value=q;s.dispatchEvent(new Event('change'));},q);
   if(label==='desktop-stable')await app.shot(join(output,'welcome.png'));
   const layout=await evaluate(()=>({w:innerWidth,h:innerHeight,canvas:document.querySelector('canvas').getBoundingClientRect().toJSON(),documentWidth:document.documentElement.scrollWidth}));
   assert.equal(layout.documentWidth,layout.w);assert.equal(layout.canvas.width,layout.w);assert.equal(layout.canvas.height,layout.h);
   await evaluate(()=>document.getElementById('primary').click());
   if(mobile){
     await swipe(w*.54,h*.57,w*.27,h*.57);await app.until(()=>oldCityStats().lane===-1);
     await swipe(w*.48,h*.62,w*.48,h*.41);await app.until(()=>oldCityStats().y>.10);
   }
   const data=await evaluate(async()=>{
     const start=performance.now(), intervals=[],groups=new Set(),draws=[],triangles=[];
     let last=start, distance=0, sampleAt=0, minScale=10;
     // Drive the same keyboard handler used by the player. Keep clear of each occupied lane.
     return await new Promise((resolve,reject)=>{
       function frame(now){
         const s=oldCityStats();
         if(s.mode!=='play'){reject(Error('unexpected '+s.mode+' at '+s.meters+' '+s.hit));return;}
         const row=s.next.find(r=>r.at-s.meters>-2.5);
         if(row && s.lane!==row.open){
           const code=s.lane<row.open?'ArrowRight':'ArrowLeft';
           dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
         }
         if(now-start>1800){intervals.push(now-last); drawSamp();}
         function drawSamp(){
           if(now-sampleAt>200){sampleAt=now;draws.push(s.calls);triangles.push(s.triangles);groups.add(s.geometries);minScale=Math.min(minScale,s.ratio);}
         }
         last=now;distance=s.meters;
         if(now-start<9500){requestAnimationFrame(frame);return;}
         const sorted=[...intervals].sort((a,b)=>a-b), pct=q=>sorted[Math.floor((sorted.length-1)*q)];
         const total=intervals.reduce((a,b)=>a+b,0);
         resolve({fps:+(1000*intervals.length/total).toFixed(1),p95ms:+pct(.95).toFixed(1),
           frames:intervals.length,seconds:+(total/1000).toFixed(2),calls:[Math.min(...draws),Math.max(...draws)],
           triangles:[Math.min(...triangles),Math.max(...triangles)],minScale,geometryCounts:[...groups],distance,coins:s.coins,resolution:s.resolution,fullscreen:!!document.fullscreenElement});
       }
       requestAnimationFrame(frame);
     });
   });
   if(label==='desktop-stable' ||label==='phone-stable'){
     await evaluate(()=>{document.querySelector('#stats').hidden=true});
     await app.shot(join(output,label+'.png'));
   }
   await key('KeyP');
   assert.equal(await evaluate(()=>localStorage.getItem('userXP')),'3781');assert.equal(await evaluate(()=>localStorage.getItem('runnerGuestWallet')),'proof');
   records.push({label,viewport:[w,h],dpr,cpuThrottle:throttle,quality:q,...data});console.log(label,JSON.stringify(data));
 }
 const errors=app.errors;assert.deepEqual(errors,[]);
 await writeFile(join(output,'results.json'),JSON.stringify({version:version.product,gpu,records,errors},null,2));
}finally{app.close();}
