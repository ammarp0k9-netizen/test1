import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {browser} from './games-browser-harness.mjs';
import {createStressScene} from './games-test-scenes.mjs';
const [root,baselineRoot,output]=process.argv.slice(2);if(!output)throw Error('Usage: node tools/games-visual-browser.mjs <candidate root> <baseline root> <output>');await mkdir(output,{recursive:true});
const app=await browser(root,{remoteStyles:false});
try{
 await app.send('Page.navigate',{url:app.url+'/__games_fixture.html'});await app.until(()=>document.readyState==='complete');await app.viewport(1120,680);
 for(const file of['runner-engine.js','runner-maps.js','runner-characters.js'])await app.send('Runtime.evaluate',{expression:await readFile(resolve(root,'js',file),'utf8')});
 for(const [version,repo]of[['before',baselineRoot],['after',root]]){
  await app.send('Runtime.evaluate',{expression:await readFile(resolve(repo,'js/runner-renderer.js'),'utf8')});
  for(const map of['classic','volcano','forest','summit','desert','harbor','neon']){
   await app.run(createStressScene,map,{w:1120,h:680,dpr:1});await app.run(()=>{for(let i=0;i<210;i++){bench.state.elapsed+=1000/60;bench.state.distance+=.24;bench.renderer.draw(bench.state)}bench.state.distance=155;bench.renderer.draw(bench.state)});
   await app.shot(resolve(output,version+'-'+map+'.png'));await app.run(()=>{bench.renderer.destroy?.();bench=null;document.body.replaceChildren()});
  }
 }
 await app.run(createStressScene,'forest',{w:1120,h:680,dpr:1});
 // The motion clip isolates the road/camera: keep the actor's lane clear.
 // Scoring/collision/collection are covered by the real-controller smoke test.
 await app.run(()=>{bench.state.entities=bench.state.entities.filter(e=>e.kind==='obstacle'&&e.lane!==1)});
 const data=await app.run(async()=>{
  const b=bench,stream=b.canvas.captureStream(24),recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:800000}),chunks=[];
  const finished=new Promise(done=>{recorder.ondataavailable=e=>chunks.push(e.data);recorder.onstop=()=>done(new Blob(chunks,{type:'video/webm'}))});
  const started=performance.now();recorder.start();await new Promise(done=>{let last=started;function draw(now){const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;b.state.elapsed+=dt*1000;b.state.distance=80+(now-started)*.024;b.state.entities.forEach(e=>{e.z-=dt*22;if(e.z+(e.length||0)<-14)e.z+=126});b.renderer.draw(b.state);if(now-started<20000)requestAnimationFrame(draw);else done()}requestAnimationFrame(draw)});recorder.stop();const blob=await finished;stream.getTracks().forEach(t=>t.stop());return await new Promise(done=>{const reader=new FileReader();reader.onload=()=>done(reader.result.split(',')[1]);reader.readAsDataURL(blob)});
 });await writeFile(resolve(output,'runner-motion.webm'),Buffer.from(data,'base64'));
 await app.run(()=>{bench.renderer.destroy();bench=null});
 if(app.errors.length)throw Error(app.errors.join('\n'));console.log('Captured 14 matching map images and a 20-second render/motion fixture.');
}finally{app.close()}
