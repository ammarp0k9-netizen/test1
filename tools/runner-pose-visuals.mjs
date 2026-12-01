import {browser} from './games-browser-harness.mjs';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),out=resolve(root,'reports/runner-motion'),app=await browser(root,{remoteStyles:false});
try{
 await app.send('Page.navigate',{url:app.url+'/__games_fixture.html'});await app.until(()=>document.readyState==='complete');
 for(const file of ['runner-engine.js','runner-maps.js','runner-characters.js','runner-renderer.js'])await app.send('Runtime.evaluate',{expression:await readFile(resolve(root,'../runner-development/baseline/js',file),'utf8')});
 await app.run(()=>window.oldPose={E:LootLinguaRunnerEngine,R:LootLinguaRunnerRenderer,C:LootLinguaRunnerCharacters});
 for(const file of ['runner-engine.js','runner-maps.js','runner-characters.js','runner-renderer.js'])await app.send('Runtime.evaluate',{expression:await readFile(resolve(root,'js',file),'utf8')});
 await app.viewport(1350,1050);
 await app.run(()=>{document.body.style.cssText='margin:0;display:grid;grid-template-columns:repeat(9,150px);background:#102330;color:#eee;font:12px Arial';
  for(const c of LootLinguaRunnerCharacters.list)for(let i=0;i<9;i++){const cell=document.createElement('div');cell.style.cssText='height:150px;text-align:center;border:1px solid #38515c;box-sizing:border-box';const label=document.createElement('div');label.dir='rtl';label.textContent=c.name+' · '+Math.round(i*100/8)+'٪';cell.append(label);const canvas=document.createElement('canvas');canvas.width=148;canvas.height=125;cell.append(canvas);document.body.append(cell);const ctx=canvas.getContext('2d');ctx.translate(74,113);LootLinguaRunnerCharacters.drawTumble(ctx,c,180,{action:'slide',fraction:i/8,fromFall:true});}
 });await app.shot(resolve(out,'roll-sequence.png'));
 for(const[w,h]of[[390,844],[1366,768]])for(const version of ['before','after']){await app.viewport(w,h);await app.run((w,h,version)=>{document.body.style.cssText='margin:0;display:block;background:#071722;overflow:hidden';document.body.replaceChildren();const c=document.createElement('canvas');c.style.display='block';document.body.append(c);const E=version==='before'?oldPose.E:LootLinguaRunnerEngine,R=version==='before'?oldPose.R:LootLinguaRunnerRenderer;const s=E.createState([]);s.mapId='forest';s.entities=[{id:1,kind:'obstacle',obstacleType:'train',lane:0,z:18,length:20,active:true},{id:3,kind:'obstacle',obstacleType:'low',lane:2,z:48,active:true}];if(version==='after')s.entities.push({id:2,kind:'chest',chestKind:'silver',lane:1,z:34,active:true});window.visualRenderer=R.createRenderer(c,{width:w,height:h});visualRenderer.draw(s)},w,h,version);await app.shot(resolve(out,'perspective-'+version+'-'+w+'.png'));await app.run(()=>visualRenderer.destroy());}
}finally{app.close()}
