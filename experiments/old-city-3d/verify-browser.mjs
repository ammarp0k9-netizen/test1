import {browser} from '../../tools/games-browser-harness.mjs';
import {steer} from './test-driver.mjs';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
const root=fileURLToPath(new URL('../../',import.meta.url)), baseline=process.argv.includes('--baseline');
const scratch=await mkdtemp(join(tmpdir(),'gate-runner-')),out=process.env.RUNNER_REPORT_DIR||scratch;
await mkdir(out,{recursive:true});
if(baseline){
  const paths=execFileSync('git',['ls-tree','-r','--name-only','73c5482','experiments/old-city-3d','js/runner-characters.js'],{cwd:root,encoding:'utf8'}).trim().split(/\r?\n/);
  for(const path of paths){const file=join(scratch,path);await mkdir(dirname(file),{recursive:true});await writeFile(file,execFileSync('git',['show','73c5482:'+path],{cwd:root,maxBuffer:2000000}));}
}
const app=await browser(root,{fixture:false,baselineRoot:scratch}),records=[];
const cases=[
 ['desktop',1280,720,1,'stable',1,75],['phone-small',320,568,2,'turbo',4,75],
 ['desktop-ultra',1440,900,1,'ultra',1,18],['phone',390,844,3,'stable',1,25],['landscape',844,390,2,'turbo',1,18]
];
if(!baseline && process.argv.includes('--soak'))cases.push(['region-soak',390,844,3,'stable',1,185]);
try{
 const version=(await app.send('Browser.getVersion')).product;
 for(const [label,w,h,dpr,quality,throttle,duration] of cases){
  const mobile=['phone-small','phone','landscape'].includes(label);
  await app.send('Emulation.setCPUThrottlingRate',{rate:throttle});
  await app.send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5});
  await app.send('Emulation.setDeviceMetricsOverride',{width:w,height:h,mobile,deviceScaleFactor:dpr});
  const path=(baseline?'/__baseline':'')+'/experiments/old-city-3d/index.html?stats&seed=7';
  await app.send('Page.navigate',{url:app.url+path});await app.until(()=>!!window.oldCityStats);
  await app.run((q)=>{const el=document.querySelector('#quality');el.value=q;el.dispatchEvent(new Event('change'));document.querySelector('#primary').click();},quality);
  // Serialize the same deterministic input driver into this isolated browser page.
  await app.send('Runtime.evaluate',{expression:'window.testSteer=('+steer.toString()+')'});
  await app.run((duration,baseline)=>{
    const start=performance.now(),times=[],draws=[],tris=[],resources=[],heap=[];
    let last=0,probe=-100,actionAt=-100,maxGap=0,night=false,bridge=false,tunnel=false;
    function tick(now){
      const elapsed=now-start;
      if(last && elapsed>2000)times.push(now-last);
      if(elapsed-actionAt>=32){
        actionAt=elapsed;const s=oldCityStats();
        if(s.mode!=='play'){window.result={error:s.mode,meters:s.meters};return;}
        let key;
        if(baseline){const r=s.next[0];if(r&&r.open!==s.lane)key=s.lane<r.open?'right':'left';}
        else key=testSteer(s);
        if(key){const code=({left:'ArrowLeft',right:'ArrowRight',jump:'ArrowUp',down:'ArrowDown'})[key];dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));}
        night||=s.daylight<.25;bridge||=s.area==='viaduct'||s.area==='classic'&&s.district;tunnel||=s.tunnel!=null&&s.tunnel<0;
        if(elapsed-probe>500){probe=elapsed;draws.push(s.calls);tris.push(s.triangles);resources.push([Math.round(elapsed/1000),s.geometries,s.textures??null]);heap.push(performance.memory?.usedJSHeapSize||0);}
      }
      last=now;if(elapsed<duration*1000){requestAnimationFrame(tick);return;}
      const sorted=[...times].sort((a,b)=>a-b),at=q=>+sorted[Math.floor((sorted.length-1)*q)].toFixed(1);
      const range=a=>[Math.min(...a),Math.max(...a)];
      const s=oldCityStats(),c=document.querySelector('canvas'),gl=c.getContext('webgl2')||c.getContext('webgl'),ex=gl.getExtension('WEBGL_debug_renderer_info');
      window.result={fps:+(1000*times.length/times.reduce((a,b)=>a+b,0)).toFixed(1),p95:at(.95),p99:at(.99),max:at(1),over50:times.filter(x=>x>50).length,over100:times.filter(x=>x>100).length,
       frames:times.length,draws:range(draws),triangles:range(tris),resources,heapMiB:range(heap.map(x=>Math.round(x/1048576))),meters:Math.round(s.meters),hearts:s.hearts,answers:s.answers,night,bridge,tunnel,gpu:ex?gl.getParameter(ex.UNMASKED_RENDERER_WEBGL):null,
       viewport:[innerWidth,innerHeight],canvas:[c.clientWidth,c.clientHeight]};
    }
    requestAnimationFrame(tick);
  },duration,baseline);
  let data;for(let i=0;i<duration+35&&!data;i++){await wait(1000);data=await app.run(()=>window.result);}
  assert.ok(data&&!data.error,JSON.stringify(data));assert.deepEqual(data.viewport,data.canvas);assert.deepEqual(app.errors,[]);
  records.push({label,quality,throttle,dpr,duration,...data});console.log(label,data.fps,data.p95,data.p99,data.draws,data.meters);
  await writeFile(join(out,(baseline?'baseline':'phase2')+'-measurements.json'),JSON.stringify({version,records},null,2));
 }
}finally{app.close();}
