import assert from 'node:assert/strict';
import {browser} from '../../tools/games-browser-harness.mjs';
import {fileURLToPath} from 'node:url';import {join} from 'node:path';
import {mkdtemp} from 'node:fs/promises';import {tmpdir} from 'node:os';
const output=process.env.RUNNER_REPORT_DIR||await mkdtemp(join(tmpdir(),'old-city-controls-'));
const a=await browser(fileURLToPath(new URL('../../',import.meta.url)),{fixture:false});
try{
 await a.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
 await a.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await a.send('Page.navigate',{url:a.url+'/experiments/old-city-3d/index.html?stats&seed=7'});await a.until(()=>!!window.oldCityStats);
 await a.run(()=>{localStorage.setItem('userXP','1789');document.querySelector('#primary').click();});
 async function swipe(dx,dy){for(const [type,pts] of [['touchStart',[{x:170,y:440}]],['touchMove',[{x:170+dx,y:440+dy}]],['touchEnd',[]]])await a.send('Input.dispatchTouchEvent',{type,touchPoints:pts});}
 await swipe(-50,0);await a.until(()=>oldCityStats().lane===-1);await swipe(55,0);await a.until(()=>oldCityStats().lane===0);
 await swipe(0,-54);await a.until(()=>oldCityStats().y>.1);await swipe(0,64);await a.until(()=>oldCityStats().roll>0);
 await swipe(0,-55);await a.until(()=>oldCityStats().y>.01&&oldCityStats().roll===0);
 await a.shot(join(output,'phase2-phone.png'));
 await a.run(()=>document.querySelector('#pause').click());const old=await a.run(()=>oldCityStats().meters);
 await a.run(()=>document.querySelector('#preview-open').click());await a.until(()=>oldCityStats().mode==='preview');
 await a.run(()=>{document.querySelector('#help-off').click();document.querySelector('#example-next').click();});
 await a.until(()=>document.querySelector('#example-status').textContent.includes('ومض'));
 assert.equal(await a.run(()=>document.querySelector('#help-off').getAttribute('aria-pressed')),'true');
 await a.shot(join(output,'assist-preview.png'));await a.run(()=>document.querySelector('#help-on').click());await a.until(()=>document.querySelector('#example-status').textContent.includes('تجاوز'));
 await a.run(()=>document.querySelector('#example-close').click());assert.equal(await a.run(()=>oldCityStats().meters),old);
 await a.run(()=>{document.querySelector('#vault-toggle').click();const q=document.querySelector('#quality');q.value='turbo';q.dispatchEvent(new Event('change'));});
 assert.match(await a.run(()=>document.querySelector('#vault').textContent),/0\/4/);
 await a.run(()=>document.querySelector('#primary').click());await a.until(()=>oldCityStats().mode==='play');
 await a.run(()=>{document.querySelector('#pause').click();document.querySelector('#exit').click();});assert.equal(await a.run(()=>oldCityStats().mode),'ready');
 assert.equal(await a.run(()=>localStorage.getItem('userXP')),'1789');
 const proof=await a.run(async()=>{
  const base='/experiments/old-city-3d/',{fresh,step}=await import(base+'course.js'),{createView}=await import(base+'scene.js');
  const c=document.createElement('canvas');c.style.cssText='position:fixed;width:320px;height:480px;left:0;top:0';document.querySelector('#game').append(c);
  const v=createView(c,LootLinguaRunnerCharacters.get('explorer'),'turbo'),gl=c.getContext('webgl2')||c.getContext('webgl');
  const s=fresh({random:()=>.5});s._nextGateAt=0;step(s,1/120);const g=s.gate;s.x=1.72;const blockers=s.entities.filter(e=>e.gateBarrier);
  const shift=g.z-16;for(const e of s.entities)e.z-=shift;
  function image(){v.render(s,0,false,true);const pix=new Uint8Array(c.width*c.height*4);gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,pix);return pix;}
  const hidden=image();blockers[0].lane=(blockers[0].lane+1)%3;const swapped=image();
  const difference=(p,q)=>p.reduce((sum,val,i)=>sum+Number(val!==q[i]),0);
  const sealed=difference(hidden,swapped);g.resolved=true;const revealed=image();const delta=difference(hidden,revealed);
  v.dispose();c.remove();return {sealed,delta};
 });assert.equal(proof.sealed,0);assert.ok(proof.delta>100);console.log('Gate pixel comparison',proof);
 await a.send('Network.setBlockedURLs',{urls:['http://*','https://*']});await a.send('Page.navigate',{url:new URL('./play.html',import.meta.url).href+'?stats'});await a.until(()=>!!window.oldCityStats);
 await a.run(()=>document.querySelector('#primary').click());await a.until(()=>oldCityStats().meters>3);
 assert.deepEqual(await a.run(()=>performance.getEntriesByType('resource').filter(r=>/^https?:/.test(r.name)).map(r=>r.name)),[]);
 assert.deepEqual(a.errors,[]);console.log('Passed normal touch inputs, both recovery settings with live preview, isolated vault, pause/exit and offline play.');
}finally{a.close();}
