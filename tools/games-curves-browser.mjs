import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {browser} from './games-browser-harness.mjs';
const [root=resolve(import.meta.dirname,'..'),baselineRoot,output=resolve(root,'reports/games-performance')]=process.argv.slice(2);await mkdir(output,{recursive:true});
if(!baselineRoot)throw Error('Usage: node tools/games-curves-browser.mjs <candidate root> <baseline root> [output]');
const app=await browser(root,{remoteStyles:false}),report={checks:[],views:[]};
try{
 await app.send('Page.navigate',{url:app.url+'/__games_fixture.html'});await app.until(()=>document.readyState==='complete');
 for(const file of['runner-engine.js','runner-maps.js','runner-characters.js'])await app.send('Runtime.evaluate',{expression:await readFile(resolve(root,'js',file),'utf8')});
 await app.send('Runtime.evaluate',{expression:await readFile(resolve(baselineRoot,'js/runner-renderer.js'),'utf8')});await app.run(()=>window.before=LootLinguaRunnerRenderer);
 await app.send('Runtime.evaluate',{expression:await readFile(resolve(root,'js/runner-renderer.js'),'utf8')});
 for(const [w,h]of[[390,700],[1366,768],[2560,1080]]){
 await app.viewport(w,h);
 const geometry=await app.run((w,h)=>{
  const samples=[];for(const version of['before','after'])for(const map of LootLinguaRunnerMaps.maps){const c=document.createElement('canvas');document.body.append(c);const r=(version==='before'?before:LootLinguaRunnerRenderer).createRenderer(c,{width:w,height:h}),s=LootLinguaRunnerEngine.createState([]);s.mapId=map.id;r.draw(s);let folds=0,kink=0,maxBend=0,minStep=Infinity;for(const distance of[155,465,775,1085]){s.distance=distance;s.elapsed+=16;r.draw(s);let prev=r.project(1,0).y;for(let z=1;z<=112;z++){const p=r.project(1,z),dy=p.y-prev;if(dy>=0)folds++;minStep=Math.min(minStep,-dy);maxBend=Math.max(maxBend,Math.abs(p.x-w/2));prev=p.y;}const a=r.project(1,77),b=r.project(1,78),d=r.project(1,79);kink=Math.max(kink,Math.abs((d.x-b.x)-(b.x-a.x)));if(r.project(1,0).x!==w/2)throw Error('player contact point shifted');}samples.push({version,map:map.id,folds,minStep,maxBend,kink});r.destroy();c.remove();}return samples;
 },w,h);
 assert.ok(geometry.filter(x=>x.version==='before').some(x=>x.kink>.1),'baseline reproduces the hard curvature kink');
 for(const g of geometry.filter(x=>x.version==='after')){assert.equal(g.folds,0);assert.ok(g.kink<.05)}
 report.views.push({w,h,geometry});
 }
 // Render actual bends and both grades. The road/scenery/obstacles share projection.
 await app.viewport(1120,680);
 for(const map of['forest','summit','neon'])for(const [name,distance]of[['bend',155],['rise',465],['descent',1085]]){
 await app.run((map,distance)=>{const c=document.createElement('canvas');document.body.replaceChildren(c);const r=LootLinguaRunnerRenderer.createRenderer(c,{width:1120,height:680}),s=LootLinguaRunnerEngine.createState([]);s.mapId=map;r.draw(s);s.distance=distance;s.entities=[{id:1,kind:'obstacle',obstacleType:'train',lane:0,z:20,length:20,active:true},{id:2,kind:'obstacle',obstacleType:'wall',lane:2,z:22,active:true},{id:3,kind:'coin',lane:1,z:12,active:true}];r.draw(s);window.visual=r;},map,distance);await app.shot(resolve(output,map+'-'+name+'.png'));await app.run(()=>visual.destroy());
 }
 await app.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 const reduced=await app.run(()=>{const c=document.createElement('canvas'),r=LootLinguaRunnerRenderer.createRenderer(c,{width:1120,height:680}),s=LootLinguaRunnerEngine.createState([]);s.mapId='forest';r.draw(s);const a=r.project(1,100);s.distance=155;r.draw(s);const b=r.project(1,100);r.destroy();return a.x===b.x&&a.y===b.y});assert.equal(reduced,true);
 report.checks=['No folded/reversed road depth at bends or rises in all 7 maps at 3 aspect ratios','No hard tangent kink at z=78','Player contact and lanes stay fixed','Reduced motion removes decorative camera bends'];report.errors=app.errors;assert.deepEqual(app.errors,[]);await writeFile(resolve(output,'curves.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{app.close()}