import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,step,action} from './course.js';
import {tunes,STEP,LANE,surfaceAt} from './motion.js';
import {steer,observation} from './test-driver.mjs';
import {sandboxVault} from './demo-vault.js';
import {exampleRound} from './recovery-preview.js';
import {explorer} from './explorer.js';

const seeded=n=>()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
function blank(extra={}){const s=fresh({random:seeded(7),...extra});s.entities.length=0;s._nextRowAt=Infinity;return s;}
function advance(s,sec){for(let n=0;n<Math.round(sec/STEP);n++)step(s,STEP);}
function truck(s,lane,z,variant,velocity=0){const e={kind:'obstacle',obstacleType:'train',id:999+s.entities.length,z,lane,variant,length:variant==='sand'?12:11,velocity,resolved:false};s.entities.push(e);return e;}
test('three presets change real acceleration, apex, flight and crossing time',()=>{
 const results=[];
 for(const tuning of Object.values(tunes)){const s=blank({tuning});action(s,'jump');action(s,'right');let peak=0,lane=0;
  do{step(s,STEP);peak=Math.max(peak,s.y);if(!lane&&s.x>=LANE*.9)lane=s.elapsed;}while(!s.grounded);
  results.push({lane,air:s.elapsed,peak});}
 assert.ok(results[0].air>results[1].air && results[1].air>results[2].air);
 assert.ok(results[1].peak>1.60 && results[1].lane<150 && results[1].lane>130);
});
test('first tick, immediate reversal, no midair boost, single-input dive to roll to jump',()=>{
 const s=blank();action(s,'right');step(s,STEP);assert.ok(s.x>0);
 advance(s,.075);const prev=s.x;action(s,'left');step(s,STEP);assert.ok(s.x<prev);
 action(s,'jump');advance(s,.13);const v=s.vy;assert.equal(action(s,'jump'),false);assert.equal(v,s.vy);
 action(s,'down');assert.ok(s.vy<=-15);advance(s,.15);assert.ok(s.grounded&&s.roll>0);
 action(s,'jump');assert.ok(!s.grounded&&s.roll===0&&s.vy>0);
});
test('dust ramp, roof coins and moving platform share world-space motion',()=>{
 const s=blank();const e=truck(s,1,1,'sand',2.7);
 s.entities.push({id:201,kind:'coin',lane:1,z:e.z+5,height:(1.55+.65)/1.65,velocity:e.velocity});
 for(let i=0;i<78;i++){step(s,STEP);if(s.support===e)assert.ok(Math.abs(s.y-surfaceAt(e,-e.z))<.001);}
 assert.equal(s.hearts,3);assert.equal(s.coins,1);assert.equal(s.support,e);assert.equal(s.latchedSurface,'sand');
 advance(s,.8);assert.equal(s.support,null);assert.ok(s.grounded&&s.y===0);
});
test('roof-to-roof jump, dive lands on the roof, roll is interruptible there',()=>{
 const s=blank();const from=truck(s,1,-9,'sand'),to=truck(s,1,6,'deck');
 Object.assign(s,{support:from,ground:1.55,y:1.55});action(s,'jump');
 advance(s,.45);action(s,'down');advance(s,.14);
 assert.equal(s.support,to);assert.ok(s.roll>0);assert.equal(s.y,1.38);action(s,'jump');assert.ok(s.vy>0);
});
test('closed van side contact costs no heart and direct impacts remove one each',()=>{
 const s=blank();truck(s,2,-1,'closed');action(s,'right');advance(s,.20);
 assert.equal(s.hearts,3);assert.equal(s.impact.kind,'side');assert.equal(s.lane,1);
 const f=blank();truck(f,1,.32,'closed');advance(f,.10);assert.equal(f.hearts,2);
 advance(f,.75);assert.equal(f.hearts,2);
 for(let i=0;i<2;i++){f.entities.length=0;advance(f,2);truck(f,f.lane,.06,'closed');advance(f,.1);}
 assert.equal(f.hearts,0);assert.equal(f.over,true);
});
test('sample educational deck, committed lane and compulsory wrong crate in all poses',()=>{
 for(const movement of ['run','jump','down','changing'])for(const correct of [true,false]){
  const s=blank();s._nextGateAt=0;step(s,STEP);const g=s.gate;assert.ok(g);
  const selected=correct?g.correctLane:(g.correctLane+1)%3;s.lane=selected;s.x=(selected-1)*LANE;
  const shift=g.z-.65;for(const e of s.entities)e.z-=shift;
  if(movement==='changing'){s.x+=(selected===2?-.1:.1);s.vx=1;}
  else if(movement!=='run')action(s,movement);
  advance(s,.055);assert.equal(g.entryLane,selected);action(s,'left');action(s,'right');assert.equal(s.lane,selected);
  s.invulnerableUntil=1e8;
  advance(s,.10);assert.equal(s.answers.length,1);assert.equal(s.hearts,3);
  if(!correct){assert.equal(action(s,'jump'),false);assert.equal(action(s,'down'),false);assert.equal(action(s,'right'),false);}
  advance(s,.9);assert.equal(s.answers.length,1);assert.equal(s.answers[0].correct,correct);
  assert.equal(s.hearts,correct?3:2);
 }
});
test('sampled long routes preserve state, exercise scheduled gates, region changes and bounded resources',()=>{
 let clean=0;
 for(let seed=1;seed<=16;seed++){
  const s=fresh({random:seeded(seed)}),areas=new Set(),seen=new Set();let night=false;
  for(let i=0;i<120*195&&!s.over;i++){
   if(i%3===0){const key=steer(observation(s));if(key)action(s,key);}
   step(s,STEP);areas.add(s.mapId);night||=s.daylight<.15;
   assert.equal(s._pool.length+s.entities.length,64);assert.ok(Number.isFinite(s.y)&&s.y>=0);
   if(s.support)seen.add(s.support.variant);
  }
  assert.ok(s.distance>4400);assert.ok(s.answers.length>=3);assert.ok(s.answers.every(e=>e.correct));
  assert.equal(areas.size,2);assert.ok(night&&seen.has('sand'));if(s.hearts===3)clean++;
 }
 assert.ok(clean>=4);
});
test('vault uses canonical waiting, capacity and duplicate receipts in a separate store',()=>{
 const store=new Map(),v=sandboxVault({getItem:k=>store.get(k),setItem:(k,x)=>store.set(k,x)});
 const now=Date.UTC(2026,10,2,10),e={kind:'bronze',pickupIndex:0,distance:720},run='demo-run-q01';
 assert.ok(!v.collect(run,e,now).reason);assert.ok(v.collect(run,e,now).reason);const c=v.list()[0];assert.equal(c.readyAt,now+1800000);
 assert.ok(v.open(c.id,now).reason);assert.ok(!v.open(c.id,c.readyAt).reason);assert.ok(v.open(c.id,c.readyAt).reason);
 for(let j=0;j<4;j++)assert.ok(!v.collect(run+j,{...e,kind:'gold'},now+(j+1)*86400000).reason);
 assert.equal(v.list().length,4);assert.equal(v.available(now+5*86400000),false);
 assert.deepEqual([...store.keys()],['lootlingua:old-city-3d:demo-vault:v2']);
});
test('one skinned draw with normalized influences and stable skeleton through all poses',()=>{
 const h=explorer({skin:'#d8a579',legs:'#173d51'}),mesh=h.root.children[0];
 assert.ok(mesh.isSkinnedMesh);assert.equal(mesh.skeleton.bones.length,16);
 const weights=mesh.geometry.attributes.skinWeight;let blended=0;
 for(let i=0;i<weights.count;i++){assert.ok(Math.abs(weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i)-1)<1e-5);blended+=Number(weights.getY(i)>0);}
 assert.ok(blended>200);
 const s=blank();action(s,'down');for(let i=0;i<60;i++){step(s,STEP);h.pose(s,STEP);mesh.updateMatrixWorld(true);}
 assert.ok(mesh.skeleton.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)));
});
test('recovery preview and live round share both modes and all four scenarios',()=>{
 for(let i=0;i<4;i++)for(const assist of [false,true]){
  const s=exampleRound(i,assist);let plan=null,heals=0;
  for(let j=0;j<330;j++){step(s,STEP);if(s.impact?.plan)plan=s.impact.plan;for(const e of s.events)if(e.type==='recovery')heals++;}
  assert.equal(s.hearts,2);
  if(!assist){assert.equal(s.lane,1);assert.equal(heals,0);assert.equal(plan,null);}
  else{assert.ok(plan);assert.equal(heals,1);if(!i)assert.equal(s.lane,2);else assert.equal(plan.action,i===2?'jump':'slide');}
 }
});
