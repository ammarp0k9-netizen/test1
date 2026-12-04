import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {fresh,step,action} from './course.js';
import {tunes,STEP,LANE,surfaceAt,vehicleKind} from './motion.js';
import {steer,observation} from './test-driver.mjs';
import {exampleRound} from './recovery-preview.js';
import {explorer} from './explorer.js';
import {Vector3,Mesh,MeshBasicMaterial,Raycaster} from './vendor/three.module.min.js';
import {trafficGeometry} from './traffic.js';
import {nextBeat} from './road-plan.js';
import {worldIds,worlds,districtAt,mapAt,hazardProgress} from './worlds.js';

const seeded=n=>()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
test('both jumps from a loading ramp onto oncoming roofs work at early and late speeds in each world',()=>{
  for(const mapId of worldIds)for(const distance of [0,1800]){
    const s=fresh({mapId,words:[],random:()=>.31});
    s._pool.push(...s.entities.splice(0));
    Object.assign(s,{distance,_row:8,_roofRuns:1,_escapeLane:0,_corridors:[[],[],[]],_nextRowDistance:distance+40,_nextRowAt:0,
      _phrase:{name:'approach',beats:['carrier'],index:0,turn:1,mirror:false,companion:'low',low:'low'}});
    step(s,STEP);
    const roofs=s.entities.filter(e=>e.row===9&&e.roofLeg!=null);
    assert.equal(roofs.length,3);
    s.lane=roofs[0].lane;s.x=(s.lane-1)*LANE;
    let jumps=0,landings=0;
    for(let tick=0;tick<750&&landings<2;tick++){
      if(jumps<2&&s.support===roofs[jumps]&&-s.support.z>=(jumps===0?6:5)){
        action(s,'jump');action(s,roofs[jumps+1].lane>s.lane?'right':'left');jumps++;
      }
      step(s,STEP);
      if(jumps>landings&&s.support===roofs[jumps])landings++;
    }
    assert.deepEqual([landings,s.hearts],[2,3],mapId+' at '+distance);
  }
});
test('all seven catalog costumes have different skinned geometry and an animated magnet grip',()=>{
 const scope={window:{}};
 runInNewContext(readFileSync(new URL('../../js/runner-characters.js',import.meta.url),'utf8'),scope);
 const list=scope.window.LootLinguaRunnerCharacters.list,counts=new Set();
 assert.equal(list.length,7);
 for(const character of list){
   const h=explorer(character),mesh=h.root.children[0],s=fresh({random:seeded(4)});
   counts.add(mesh.geometry.attributes.position.count);
   h.pose(s,.016);const first=h.grip.getWorldPosition(new Vector3());s.phase+=1.8;h.pose(s,.016);
   assert.ok(h.grip.getWorldPosition(new Vector3()).distanceTo(first)>.015,character.id);
   assert.equal(mesh.isSkinnedMesh,true);mesh.geometry.dispose();mesh.material.dispose();mesh.skeleton.dispose();
 }
 assert.equal(counts.size,7);
});
function blank(extra={}){const s=fresh({random:seeded(7),...extra});s.entities.length=0;s._nextRowAt=Infinity;return s;}
function advance(s,sec){for(let n=0;n<Math.round(sec/STEP);n++)step(s,STEP);}
function truck(s,lane,z,variant,velocity=0){const e={kind:'obstacle',obstacleType:'train',id:999+s.entities.length,z,lane,variant,length:variant==='sand'?12:11,velocity,resolved:false};s.entities.push(e);return e;}
test('every selectable start retains its district, signature and reserved lane with rotation off',()=>{
 assert.deepEqual(worldIds,['classic','volcano','forest','summit','desert','harbor','neon']);
 for(const id of worldIds){
  const s=fresh({mapId:id,random:seeded(8)});let found=false;
  assert.equal(s._nextMapAt,Infinity);assert.equal(districtAt(24),false);assert.equal(districtAt(176),true);assert.equal(districtAt(350),false);
  for(let i=0;i<120*50;i++){
   if(i%4===0){const key=steer(observation(s));if(key)action(s,key);}
   step(s,STEP);assert.equal(s.mapId,id);
   for(const e of s.entities)if(e.signature){
    assert.equal(e.signature,id);assert.equal(e.obstacleType,worlds[id].action);
    if(e.wide)assert.equal(new Set(s.entities.filter(o=>o.wide&&o.row===e.row).map(o=>o.lane)).size,3);
    else assert.notEqual(e.lane,e.routeLane);
    found=true;
   }
  }
  assert.ok(found,id);
 }
});
test('a wide encounter judges the action once, even during a lane change',()=>{
 for(const id of ['harbor','volcano','forest'])for(const lateral of ['left','right',null])for(const correct of [true,false]){
  const s=blank({mapId:id}),kind=worlds[id].action;
  for(let lane=0;lane<3;lane++)s.entities.push({kind:'obstacle',obstacleType:kind,id:100+lane,signature:id,lane,z:2.18,length:0,wide:true,requiredRow:true});
  if(correct)action(s,id==='harbor'||id==='forest'?'down':'jump');
  advance(s,.067);if(lateral)action(s,lateral);advance(s,.14);
  assert.equal(s.hearts,correct?3:2);
 }
});
test('pressure can require a lane and an action, with a moving or static flank',()=>{
 let rng=seeded(11);const s=fresh({random:rng,words:[]}),actions=new Set();let traffic=false;
 for(let i=0;i<60*160&&!s.over;i++){
  if(i%2===0){const k=steer(observation(s));if(k)action(s,k);}step(s,1/60);
  if(i%10)continue;
  for(const e of s.entities)if(e.requiredRow && e.lane===e.routeLane){
   actions.add(e.obstacleType);
   traffic||=s.entities.some(o=>o.row===e.row && o.convoy && o.cruise<0);
  }
 }
 assert.deepEqual(actions,new Set(['low','duckwall']));assert.ok(traffic);
});
test('normal and question tunnels conceal rotation, and a tour visits all seven maps',()=>{
 const s=blank({mapId:'forest',rotateMaps:true,words:[]}),visited=new Set([s.mapId]);
 for(let i=0;i<6;i++){
  const from=s.mapId;s._nextMapAt=0;s._outdoorSinceTunnel=9000;step(s,STEP);
  const t=s.mapTunnel;assert.ok(t && t.z>0);assert.equal(t.mapId,from);assert.equal(s.mapId,from);
  assert.equal(mapAt(s,t.z+1),from);assert.equal(mapAt(s,t.z+t.length),t.destination);
  t.z=56-t.length+.33;step(s,STEP);assert.equal(s.mapId,from);
  advance(s,.05);assert.equal(s.mapId,t.destination);assert.ok(t.z<0 && t.z+t.length>0);
  visited.add(s.mapId);t.z=-t.length-17;step(s,STEP);assert.equal(s.mapTunnel,null);
 }
 assert.equal(visited.size,7);
 const q=blank({mapId:'harbor',rotateMaps:true});q._mapTime=50000;q._nextMapAt=34000;q._nextGateAt=0;q._random=()=>.26;
 step(q,STEP);const gate=q.gate;assert.ok(gate?.destination);assert.equal(q.mapId,'harbor');
 gate.z=56-gate.length+.02;step(q,STEP);assert.equal(q.mapId,gate.destination);assert.ok(gate.z<0&&gate.z+gate.length>0);
});
test('hazard timing follows approach time, and ducking, jumping and the metro bollards have distinct outcomes',()=>{
 for(const speed of [14,23,32]){
  const s=blank({mapId:'volcano'});s.distance=(speed-14)*70;s.entities.push({kind:'obstacle',signature:'volcano',obstacleType:'low',id:0,lane:0,z:2.12*speed,length:0});
  step(s,STEP);const e=s.entities[0];assert.equal(hazardProgress(e.cueSeconds,2.05,.78),0);
  e.z=.77*speed;step(s,STEP);assert.equal(hazardProgress(e.cueSeconds,2.05,.78),1);
  e.z=speed*1.25;step(s,STEP);assert.equal(hazardProgress(e.cueSeconds,2.05,.78),1);
 }
 const contact=(id,move,ms=1000)=>{
  const s=blank({mapId:id});s.elapsed=ms;
  s.entities.push({kind:'obstacle',signature:id,obstacleType:worlds[id].action,id:0,lane:1,z:2.0,length:0});
  if(move)action(s,move);advance(s,.18);return s.hearts;
 };
 assert.equal(contact('forest','down'),3);assert.equal(contact('volcano','jump'),3);assert.equal(contact('volcano','down'),2);
 assert.equal(contact('harbor','down'),3);assert.equal(contact('harbor','jump'),2);
 assert.equal(contact('neon','jump',2100),3);assert.equal(contact('neon',null),2);
});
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
  const s=fresh({random:seeded(seed),rotateMaps:true}),areas=new Set(),seen=new Set();let night=false;
  for(let i=0;i<120*195&&!s.over;i++){
   if(i%3===0){const key=steer(observation(s));if(key)action(s,key);}
   step(s,STEP);areas.add(s.mapId);night||=s.daylight<.15;
   assert.equal(s._pool.length+s.entities.length,128);assert.ok(Number.isFinite(s.y)&&s.y>=0);
   if(s.support)seen.add(s.support.variant);
  }
  assert.ok(s.distance>4400);assert.ok(s.answers.length>=3);assert.ok(s.answers.every(e=>e.correct));
  assert.ok(areas.size>=2);assert.ok(night&&['bus','car','sand'].some(k=>seen.has(k)));if(s.hearts===3)clean++;
 }
 assert.ok(clean>=4);
});
test('opening rows vary, with visible traffic, different clear lanes and reachable moving roof pickups',()=>{
 const layouts=new Set(),vehicles=new Set(),openingLanes=new Set();
 for(let seed=1;seed<=48;seed++){
   const s=fresh({random:seeded(seed)}),obs=s.entities.filter(e=>e.kind==='obstacle');
   layouts.add(obs.map(e=>[e.lane,e.obstacleType,e.variant||''].join('/')).join(','));
   assert.ok(obs.filter(e=>e.z<86).length>=5);
   const first=obs.find(e=>e.row===1&&e.obstacleType==='train');
   assert.ok(first&&first.z>=17&&first.z<=21);openingLanes.add(first.lane);
   for(const e of obs.filter(e=>['bus','car'].includes(e.variant))){
     vehicles.add(e.variant);assert.ok(e.velocity>0);assert.equal(surfaceAt(e,0),0);
     for(const c of s.entities.filter(c=>c.carrier===e.id)){
       assert.equal(c.velocity,e.velocity);assert.ok(Math.abs(c.height*1.65-surfaceAt(e,c.z-e.z)-.65)<1e-7);
     }
   }
 }
 assert.ok(layouts.size>40);assert.equal(openingLanes.size,3);assert.equal(vehicles.size,2);
 for(const variant of ['bus','car']){
   const s=blank(),e=truck(s,1,1,variant,3.6);e.length=vehicleKind[variant].length;
   s.entities.push({id:5,kind:'coin',lane:1,z:e.z+e.length*.7,velocity:e.velocity,height:(vehicleKind[variant].height+.65)/1.65});
   let roof=false;for(let i=0;i<205;i++){step(s,STEP);if(s.support===e&&s.y>=vehicleKind[variant].height-.001)roof=true;}
   assert.ok(roof);assert.equal(s.hearts,3);assert.equal(s.coins,1);
 }
});
test('pressure rows close up in metres, release rows spread out, and coaches pass an open lane',()=>{
 const spacing=(world)=>{
  const state={_random:seeded(5)},gaps={};
  for(let i=0;i<24;i++){
   const {phase,gap}=nextBeat(state,world);
   (gaps[phase]??=[]).push(gap);
  }
  return gaps;
 };
 const early=spacing(50),late=spacing(2100);
 assert.ok(Math.max(...late.pressure)<Math.min(...early.pressure));
 assert.ok(Math.min(...late.recovery)>Math.max(...late.pressure)+7);
 const s=fresh({random:seeded(7)});let earlySpeed=0,lateSpeed=0,movingPasses=0,inside=0;
 for(let i=0;i<60*145;i++){
  if(i%2===0){const key=steer(observation(s));if(key)action(s,key);}
  step(s,1/60);if(i%12)continue;
  const hazards=s.entities.filter(e=>e.kind==='obstacle' && !e.gateBarrier);
  for(const e of hazards){
   const front=s.distance+e.z,end=front+(e.length||.4);
   if(!e.requiredRow)assert.ok(!s._corridors[e.lane].some(span=>front<span.to-.05 && end>span.from+.05));
   else if(e.lane===e.routeLane)assert.ok(['low','duckwall','overhead'].includes(e.obstacleType));
   if(!e.coach||e.z<0||e.z>25)continue;
   const other=hazards.find(o=>o.coach && o.row===e.row && o.lane!==e.lane && Math.abs(o.z-e.z)<12);
   if(!other || other.velocity>=-.6 || e.velocity>=-.6)continue;
   movingPasses++;
   if(s.distance<600)earlySpeed=Math.max(earlySpeed,-e.velocity);
   if(s.distance>1850)lateSpeed=Math.max(lateSpeed,-e.velocity);
  }
  if(s.gate?.resolved && -s.gate.z>35 && s.gate.z+s.gate.length>65 && hazards.some(e=>e.tunnelId===s.gate.id && e.z>5 && e.z<65))inside++;
 }
 assert.ok(earlySpeed>0 && lateSpeed>earlySpeed+2 && movingPasses>5 && inside>0,JSON.stringify({earlySpeed,lateSpeed,movingPasses,inside}));
});
test('moving car rack and cabin have a single visible roof face throughout their length',()=>{
 const g=trafficGeometry('car'),mat=new MeshBasicMaterial(),mesh=new Mesh(g,mat);
 const ray=new Raycaster(),down=new Vector3(0,-1,0);
 for(let z=3.04;z<7.55;z+=.097){
  ray.set(new Vector3(.183,5,-z),down);
  const hits=ray.intersectObject(mesh,false);
  assert.ok(hits.length && Math.abs(hits[0].point.y-vehicleKind.car.height)<.002);
  assert.ok(!hits[1] || hits[1].distance-hits[0].distance>.002);
 }
 g.dispose();mat.dispose();
});
test('generated jump trails can be taken straight through to the landing with live traffic',()=>{
 let jumps=0,arcs=0,fast=0;
 for(const seed of [1,7,18]){
  const s=fresh({random:seeded(seed)}),seen=new Set();
  for(let i=0;i<60*155 && !s.over;i++){
   if(i%2===0){const key=steer(observation(s));if(key)action(s,key);}
   step(s,1/60);
   if(s.gate&&!s.gate.resolved)continue;
   const hurdle=s.entities.find(e=>e.obstacleType==='low' && !seen.has(e.id) && e.z/s.speed>.22 && e.z/s.speed<.26);
   if(!hurdle)continue;
   seen.add(hurdle.id);
   const probe=blank();
   Object.assign(probe,{distance:s.distance,speed:s.speed,elapsed:s.elapsed,lane:hurdle.lane,x:(hurdle.lane-1)*LANE,
    _nextGateAt:Infinity,_nextMapAt:Infinity,_nextMagnet:Infinity,chestsEnabled:false,_corridors:structuredClone(s._corridors)});
   probe.entities=s.entities.filter(e=>e.kind!=='gate' && !e.gateBarrier).map(e=>({...e}));
   const trail=probe.entities.filter(e=>e.row===hurdle.row && e.lane===hurdle.lane && e.requires==='jump');
   action(probe,'jump');advance(probe,.68);
   assert.equal(probe.hearts,3,'unsafe jump in seed '+seed+' at '+Math.round(s.distance));
   assert.ok(probe.grounded && !probe.support);assert.ok(trail.every(c=>c.collected));
   jumps++;if(trail.length)arcs++;if(s.speed>30)fast++;
  }
 }
 assert.ok(jumps>30 && arcs>8 && fast>10);
});
test('the second approaching convoy closes the former opening with time to cross one lane',()=>{
 let switches=0,fastTrucks=0;
 for(const seed of [1,4,9]){
  const s=fresh({random:seeded(seed)}),seen=new Set();let first=null;
  for(let i=0;i<60*150 && !s.over;i++){
   if(i%2===0){const key=steer(observation(s));if(key)action(s,key);}
   step(s,1/60);
   if(i%3)continue;
   const vehicles=s.entities.filter(e=>e.convoy && e.pace==='pressure');
   const head=vehicles.find(e=>e.z<2 && e.z>-.5 && !seen.has(e.row));if(!head)continue;
   const group=vehicles.filter(e=>e.row===head.row);if(group.length!==2)continue;
   seen.add(head.row);const lane=3-group[0].lane-group[1].lane;
   const truck=group.find(e=>e.freight);
   if(!truck){
    first={lane,distance:s.distance,clearAt:s.elapsed+1000*Math.max(...group.map(e=>(e.z+e.length)/(s.speed-e.velocity)))};
   }else if(first && s.distance-first.distance<130 && lane!==first.lane){
    assert.equal(Math.abs(lane-first.lane),1);
    assert.ok(s.elapsed-first.clearAt>360);
    if(s.speed>30 && truck.velocity< -11)fastTrucks++;
    switches++;first=null;
   }
  }
 }
 assert.ok(switches>=9 && fastTrucks>=4);
});
test('edge and vehicle grazes share a timed warning, with one loss for a second distinct bump',()=>{
 for(const dir of ['left','right']){
   const s=blank();action(s,dir);advance(s,.24);action(s,dir);step(s,STEP);
   assert.equal(s.hearts,3);assert.ok(s.elapsed<s.dizzyUntil && s.speed<12);
   advance(s,.30);assert.ok(s.speed>12);action(s,dir);step(s,STEP);assert.equal(s.hearts,2);
   advance(s,1.65);action(s,dir);step(s,STEP);assert.equal(s.hearts,2);
   advance(s,1.65);action(s,dir);step(s,STEP);assert.equal(s.hearts,2);
 }
 const s=blank(),car=truck(s,2,-.3,'closed');car.length=15;
 action(s,'right');advance(s,.18);assert.equal(s.hearts,3);
 advance(s,.12);assert.equal(s.hearts,3);action(s,'right');advance(s,.18);
 assert.equal(s.hearts,2);advance(s,.25);assert.equal(s.hearts,2);
 const mixed=blank();mixed.lane=0;mixed.x=-LANE;action(mixed,'left');step(mixed,STEP);
 truck(mixed,1,-1,'closed');action(mixed,'right');advance(mixed,.2);assert.equal(mixed.hearts,2);
 const last=blank();last.hearts=1;last.lane=0;last.x=-LANE;
 action(last,'left');step(last,STEP);action(last,'left');step(last,STEP);
 assert.ok(last.over&&last.hit==='side');
});
test('a moving bus slows behind a barrier and its roof coins keep the same offset',()=>{
 const s=blank(),bus=truck(s,2,18,'bus',4.5);Object.assign(bus,{cruise:4.5,length:15,wheelTravel:0});
 const wall={kind:'obstacle',id:202,lane:2,z:35,obstacleType:'wall'};
 const coin={kind:'coin',id:203,lane:2,z:28,carrier:bus.id,height:1.7,velocity:4.5};
 s.entities.push(wall,coin);
 for(let i=0;i<180;i++){
   step(s,STEP);assert.ok(wall.z-bus.z-bus.length>=1.29);
   assert.equal(coin.velocity,bus.velocity);assert.ok(Math.abs(coin.z-bus.z-10)<1e-7);
 }
 assert.ok(bus.velocity<.2 && bus.wheelTravel>0);
});
test('stepping from a bus onto a lower car preserves a forward airborne arc',()=>{
 const s=blank(),bus=truck(s,1,-14.99,'bus',3),car=truck(s,1,.05,'car',3);
 bus.length=15;car.length=7.6;Object.assign(s,{y:2.05,ground:2.05,support:bus});
 let airborne=0,highest=s.y,walked=0,before=s.distance;
 for(let i=0;i<50;i++){
  const prev=s.y;step(s,STEP);
  assert.ok(prev-s.y<.13);
  if(!s.grounded){airborne++;highest=Math.max(highest,s.y);assert.equal(s.airCarry,3);}
  if(airborne && s.grounded){assert.equal(s.support,car);walked=s.distance-before;break;}
 }
 assert.ok(airborne>=30 && highest>2.05 && walked>4);
});
test('warnings flash both approaching vehicles, sound once per group and ignore parked traffic',()=>{
 const s=blank(),a=truck(s,1,15,'closed',-3),b=truck(s,2,16,'closed',-3),parked=truck(s,0,12,'closed',0);
 let horns=0;
 for(let i=0;i<25;i++){step(s,STEP);horns+=s.events.filter(e=>e.type==='vehicle-warning').length;}
 assert.equal(horns,1);assert.ok(a.warnedAt && b.warnedAt);assert.equal(parked.warnedAt,undefined);
});
test('grounded stride places a boot on the street and a collected coin remains available for its glow',()=>{
 const s=blank(),h=explorer({skin:'#d8a579',legs:'#173d51'});
 s.entities.push({id:412,kind:'coin',lane:1,z:.5});
 for(let i=0;i<60;i++){
   step(s,STEP);h.pose(s,STEP);
   assert.ok(Math.abs(Math.min(...h.contacts.map(p=>p.y))-s.y)<.013);
 }
 assert.equal(s.coins,1);const c=s.entities.find(e=>e.id===412);
 assert.ok(c.collected&&c.pickedAt>0&&Number.isFinite(c.pickY));
});
test('street takeoff cannot mount a long flank; a parallel roof is a valid origin',()=>{
 for(const variant of ['bus','sand']){
   const s=blank();action(s,'jump');advance(s,.24);
   const target=truck(s,2,-5.3,variant);target.length=15;action(s,'right');
   for(let i=0;i<30;i++){step(s,STEP);assert.notEqual(s.support,target);assert.ok(LANE-s.x>=1.33);}
   assert.equal(s.hearts,3);assert.ok(s.starsUntil-s.elapsed>2000);
 }
 const roof=blank(),from=truck(roof,1,-5,'sand'),to=truck(roof,2,-5,'sand');
 Object.assign(roof,{support:from,ground:1.55,y:1.55});action(roof,'right');advance(roof,.21);
 assert.equal(roof.support,to);assert.equal(roof.hearts,3);
});
test('a committed last-instant exit grazes a truck; blocked exits and straight hits cost a heart',()=>{
 for(const open of [true,false]){
   const s=blank();truck(s,1,.31,'closed');if(!open)truck(s,2,-2,'closed');action(s,'right');advance(s,.24);
   assert.equal(s.hearts,open?3:2);
   if(open){assert.equal(s.lane,2);assert.ok(s.x>2 && !s.noseDodge && s.starsUntil>s.elapsed);}
 }
 const s=blank();truck(s,1,.2,'closed');advance(s,.2);assert.equal(s.hearts,2);
});
test('skinned runner stays outside the truck side during the stumble pose',()=>{
 const h=explorer({skin:'#d8a579',legs:'#173d51'}),mesh=h.root.children[0],p=new Vector3(),s=blank();
 truck(s,2,-1,'closed').length=18;action(s,'right');
 for(let i=0;i<54;i++){
   step(s,STEP);h.pose(s,STEP);if(i%3)continue;h.root.updateMatrixWorld(true);
   for(let k=0;k<mesh.geometry.attributes.position.count;k++){
     mesh.getVertexPosition(k,p).applyMatrix4(mesh.matrixWorld);
     assert.ok(p.x<LANE-.94,'body overlaps vehicle side at '+s.elapsed+' ms');
   }
 }
});
test('distant gate preserves all previously visible coins and roof carriers',()=>{
 const s=fresh({random:seeded(8)});s._nextGateAt=0;
 const items=s.entities.map(e=>[e,e.id]);step(s,STEP);
 assert.ok(s.gate.z>160 && !s.gate.announced && s.speed>13);
 assert.ok(items.every(([e,id])=>s.entities.includes(e)&&e.id===id));
 const shift=s.gate.z-62;for(const e of s.entities)e.z-=shift;
 step(s,STEP);assert.ok(s.gate.announced);
});
test('magnet is spaced, collects each nearby coin once, respects the gate, and expires',()=>{
 const s=blank();s._nextMagnet=0;step(s,STEP);const m=s.entities.find(e=>e.kind==='magnet');assert.ok(m);
 assert.ok(s._nextMagnet-s.distance>=490);m.z=.05;s.lane=m.lane;s.x=(m.lane-1)*LANE;step(s,STEP);
 assert.ok(s.magnetUntil>s.elapsed+6400);
 const coin=(id,z)=>({id,z,kind:'coin',lane:(s.lane+1)%3,height:1.8,requires:'jump'});
 const cash=coin(501,2);s.entities.push(cash);advance(s,.27);
 assert.ok(cash.collected);assert.equal(s.coins,1);advance(s,.12);assert.equal(s.coins,1);
 const gated=coin(502,5);s.entities.push(gated);s._nextGateAt=0;step(s,STEP);
 s.gate.z=3;gated.pulling=false;step(s,STEP);assert.ok(!gated.pulling);
 const expired=blank();expired.magnetUntil=1;expired.entities.push(coin(503,.04));step(expired,STEP);assert.equal(expired.coins,0);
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

test('an oncoming loaded ramp supports a runner at maximum pace on every map',()=>{
  for(const mapId of worldIds){
    const s=blank({mapId});s.distance=1500;
    const carrier=truck(s,1,2,'sand',-13);carrier.mapId=mapId;
    s.entities.push({id:17,kind:'coin',lane:1,z:carrier.z+7,velocity:-13,height:(1.55+.65)/1.65,carrier:carrier.id});
    let reachedTop=false;
    for(let i=0;i<52;i++){
      step(s,STEP);
      if(s.support===carrier && Math.abs(s.y-1.55)<.002)reachedTop=true;
    }
    assert.ok(reachedTop,mapId);assert.equal(s.coins,1,mapId);assert.equal(s.hearts,3,mapId);
  }
});
test('paired generated roofs provide a ramp transfer, a reachable coin trail and an open ground exit',()=>{
  for(const mapId of worldIds){
    let seed=1,source,pair;
    for(;seed<80;seed++){
      source=fresh({words:[],random:seeded(seed),mapId});
      pair=source.entities.filter(e=>e.row===1 && e.roofLeg!=null);
      if(pair.length===2 && source.entities.some(e=>e.carrier===pair[0].id))break;
    }
    assert.ok(seed<80,mapId);
    const [first,second]=pair,ground=first.routeLane;
    assert.equal(Math.abs(first.lane-second.lane),1);assert.equal(first.variant,'sand');assert.equal(second.variant,'closed');assert.ok(second.velocity<0);
    const direction=second.lane>first.lane?'right':'left';
    Object.assign(source,{lane:first.lane,x:(first.lane-1)*LANE});
    let changed=false,landed=false;
    for(let i=0;i<500 && !landed;i++){
      if(!changed && source.support===first && -first.z>vehicleKind[first.variant].ramp+2){
        action(source,'jump');action(source,direction);changed=true;
      }
      step(source,STEP);landed=source.support===second;
    }
    assert.ok(changed && landed,JSON.stringify({mapId,seed,changed,first:first.variant,second:second.variant}));assert.ok(source.coins>0,mapId);
    const road=fresh({words:[],random:seeded(seed),mapId});
    Object.assign(road,{lane:ground,x:(ground-1)*LANE});
    while(road.distance<first.length+27 && !road.over)step(road,STEP);
    assert.equal(road.hearts,3,mapId);
  }
});

test('a wrong gate crate charges once and assists only after the collision',()=>{
 for(const enabled of [true,false])for(const lane of [0,2]){
   const s=blank({autoRecovery:enabled});s._nextGateAt=0;step(s,STEP);
   const g=s.gate;const correct=g.correctLane,wrong=lane===correct?1:lane;
   s.lane=wrong;s.x=(wrong-1)*LANE;
   const shift=g.z-.65;for(const e of s.entities)e.z-=shift;
   while(s.hearts===3 && s.elapsed<2200)step(s,STEP);
   assert.equal(s.hearts,2);assert.equal(s.lane,wrong);
   advance(s,1);assert.equal(s.hearts,2);assert.equal(s.lane,enabled?correct:wrong);
   assert.equal(s.answers[0].correct,false);
 }
});
