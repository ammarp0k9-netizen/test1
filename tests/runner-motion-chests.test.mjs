import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {applyProfileIntent,TREASURE_TYPES,treasureChests} from '../js/profile-sync-policy.mjs';
import {createProfileHarness} from './profile-cloud-harness.mjs';
const root={};vm.runInNewContext(await readFile(new URL('../js/runner-engine.js',import.meta.url),'utf8'),{window:root});
const E=root.LootLinguaRunnerEngine;
const make=()=>{const s=E.createState([]);s._nextRowAt=s._nextGateAt=Infinity;return s};
function add(s,entry){const e=s._pool.pop();Object.assign(e,{id:s._nextId++,active:true,resolved:false,lane:1,z:.1},entry);s.entities.push(e);return e}
const pickup=(n=0,patch={})=>({type:'treasure-runner',day:'2026-12-01',runId:'synthetic-run-123',eventId:'pickup-'+n,pickupIndex:n,kind:'bronze',distance:900+n*1800,xpRoll:.4,freezeRoll:.9,...patch});
for(const fraction of [.07,.3,.5,.8,.97])test('fast fall begins immediately and continuously at jump fraction '+fraction,()=>{
 const s=make();E.jump(s);s.elapsed=E.constants.JUMP_MS*fraction;const height=E.getPose(s).feet;
 assert.equal(E.slide(s),true);assert.equal(E.getAction(s),'fall');assert.equal(E.getPose(s).feet,height);
 assert.equal(E.jump(s),false);assert.equal(E.slide(s),false);let previous=height;
 while(s.action==='fall'){E.update(s,10);const p=E.getPose(s);assert.ok(p.feet<=previous+1e-8);assert.ok(p.feet>=p.floor);previous=p.feet;}
 assert.equal(E.getAction(s),'slide');assert.equal(E.getPose(s).feet,0);assert.equal(s._queuedAction,null);
 assert.equal(E.jump(s),true);assert.equal(E.getAction(s),'jump');
});
test('fast fall lands on actual roofs and follows a moving ramp without sinking',()=>{
 for(const z of [-3,-10,-19]){const s=make();add(s,{kind:'obstacle',obstacleType:'train',length:20,z});E.jump(s);s.elapsed=200;E.slide(s);
 for(let i=0;i<24;i++){E.update(s,10);const p=E.getPose(s);assert.ok(p.feet>=p.floor);}
 assert.equal(E.getAction(s),'slide');assert.ok(E.getPose(s).floor>0);assert.equal(s.hearts,3);}
});
test('fast fall does not phase through a low obstacle while airborne; entry locks still block it',()=>{
 const s=make();E.jump(s);s.elapsed=10;E.slide(s);add(s,{kind:'obstacle',obstacleType:'low'});E.update(s,50);assert.equal(s.hearts,2);
 const lock=make();lock.gate={id:7,z:0,resolved:false,entryReleased:false,correctLane:0};lock.lane=1;assert.equal(E.slide(lock),false);
});
test('chests are optional, scarce, safely placed and do not consume gameplay RNG',()=>{
 let randomCalls=0;const s=E.createState([],{random:()=>{randomCalls++;return .3}});s._nextRowAt=s._nextGateAt=Infinity;s.distance=800;const before=randomCalls;
 E.update(s,10);assert.equal(s.entities.some(e=>e.kind==='chest'),false);
 E.configureChests(s,true,42);E.update(s,10);const c=s.entities.find(e=>e.kind==='chest');assert.ok(c);assert.equal(randomCalls,before);
 assert.ok(['bronze','silver','gold'].includes(c.chestKind));
 s.distance=2500;s._row++;E.update(s,10);assert.equal(s.entities.filter(e=>e.kind==='chest').length,2);
 s.distance=5000;s._row++;E.update(s,10);assert.equal(s.chestCount,2);
 const blocked=make();blocked.distance=800;E.configureChests(blocked,true,42);for(let lane=0;lane<3;lane++)add(blocked,{kind:'obstacle',obstacleType:'train',length:20,lane,z:96});E.update(blocked,10);assert.equal(blocked.chestCount,0);
});
test('collecting a chest emits exactly one event and does not directly credit coins or XP',()=>{
 const s=make(),c=add(s,{kind:'chest',chestKind:'silver',pickupIndex:0});E.update(s,20);assert.equal(c.collected,true);assert.equal(s.events.filter(e=>e.type==='chest').length,1);assert.equal(s.coins,0);
 E.update(s,20);assert.equal(s.events.filter(e=>e.type==='chest').length,0);
});
test('all six sources share four slots, no overflow, compensation or replacement',()=>{
 let p={};for(let i=0;i<2;i++)p=applyProfileIntent(p,pickup(i),{now:1000}).profile;
 p=applyProfileIntent(p,{type:'treasure-training',day:'2026-12-01',game:'runner',score:3,eventId:'training',xpRoll:.5,freezeRoll:.9},{now:1000}).profile;
 p.motivationRewards={rewards:{first:{id:'first',kind:'mastery'}}};p=applyProfileIntent(p,{type:'treasure-achievement',awardId:'first',eventId:'mastery',xpRoll:.5,freezeRoll:.9},{now:1000}).profile;
 assert.equal(treasureChests(p).length,4);const result=applyProfileIntent(p,pickup(0,{runId:'another-run-123',day:'2026-12-02'}));assert.equal(result.reason,'treasure-full');assert.deepEqual(result.profile,p);assert.equal(result.effects.reward,undefined);assert.equal(p.extraChestState.transferred,undefined);
});
test('daily limit survives opening, repeated runs and guest import',()=>{
 let p={};for(let n=0;n<2;n++){p=applyProfileIntent(p,pickup(n),{now:1000}).profile;const c=p.extraChests[0];p=applyProfileIntent(p,{type:'treasure-open',eventId:'open-'+n,chestId:c.id},{now:c.readyAt}).profile;}
 assert.equal(p.extraChests.length,0);assert.equal(applyProfileIntent(p,pickup(0,{runId:'another-run-123'})).reason,'runner-chest-daily-limit');
 const imported=applyProfileIntent({}, {type:'guest-import',profile:p}).profile;assert.equal(applyProfileIntent(imported,pickup(0,{runId:'another-run-123'})).reason,'runner-chest-daily-limit');
});
for(const kind of ['bronze','silver','gold'])test(kind+' has bounded rewards, real wait, one-time consumption and no premature reward',()=>{
 const policy=TREASURE_TYPES[kind],p=applyProfileIntent({},pickup(0,{kind,xpRoll:.999,freezeRoll:0}),{now:1000}).profile,c=p.extraChests[0];assert.equal(c.readyAt,1000+policy.minutes*60000);assert.equal(p.userXP,undefined);assert.equal(p.runnerCoins,undefined);
 assert.equal(applyProfileIntent(p,{type:'treasure-open',eventId:'open',chestId:c.id},{now:c.readyAt-1}).reason,'extra-chest-waiting');
 const result=applyProfileIntent(p,{type:'treasure-open',eventId:'open',chestId:c.id},{now:c.readyAt});assert.equal(result.profile.runnerCoins,policy.maxCoins);assert.equal(result.profile.userXP,policy.maxXP);assert.equal(result.profile.streakFreezes,1);
 assert.equal(applyProfileIntent(result.profile,{type:'treasure-open',eventId:'retry',chestId:c.id},{now:c.readyAt}).reason,'extra-chest-unavailable');
 assert.equal(applyProfileIntent(p,pickup(),{consumedExtraIds:new Set([c.id])}).reason,'runner-chest-already-earned');
});
test('two simultaneous account admissions serialize against the same last slot',async()=>{
 const h=createProfileHarness({profile:{extraChests:Array.from({length:3},(_,i)=>({id:'existing-'+i,kind:'training',readyAt:0,xp:7,freezes:0}))}});h.seedSnapshot();
 const result=await Promise.all([h.root.commitProfileIntent(pickup(0)),h.root.commitProfileIntent(pickup(1))]);assert.equal(result.filter(r=>r.applied).length,1);assert.equal(result.filter(r=>r.reason==='treasure-full').length,1);assert.equal(h.docs.get(h.path()).extraChests.length,4);
});
test('pending local admissions reserve slots and pending opens never free them',()=>{
 const h=createProfileHarness({profile:{}});h.seedSnapshot();h.root.queueProfileIntent(pickup(0));h.root.queueProfileIntent(pickup(1));
 let projected=h.root.projectPendingTreasure(h.docs.get(h.path()));assert.equal(projected.extraChests.length,2);assert.ok(projected.extraChests.every(c=>c.pending));
 h.root.queueProfileIntent({type:'treasure-open',eventId:'open',chestId:projected.extraChests[0].id});projected=h.root.projectPendingTreasure(h.docs.get(h.path()));assert.equal(projected.extraChests.length,2);
 assert.ok([...h.localStorage.values.keys()].some(key=>key.includes('treasure-v2:')));
});
test('a lost acknowledgement replays the same pickup receipt without a second chest',async()=>{
 const h=createProfileHarness({profile:{}});h.seedSnapshot();await h.root.commitProfileIntent(pickup());await h.root.commitProfileIntent(pickup());assert.equal(h.docs.get(h.path()).extraChests.length,1);
});
