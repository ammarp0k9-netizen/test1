import assert from 'node:assert/strict';
import test from 'node:test';
import {createQualityGovernor} from '../js/game-graphics.mjs';
test('quality changes only after sustained load, stays bounded and recovers gradually',()=>{
 const changes=[];const q=createQualityGovernor(x=>changes.push(x));let now=100;
 q.sample(now,2);q.sample(now+=80,20);for(let i=0;i<30;i++)q.sample(now+=16.67,2);
 assert.deepEqual(changes,[1]);
 for(let i=0;i<200;i++)q.sample(now+=33.34,14);
 assert.ok(q.diagnostics().scale<1&&q.diagnostics().scale>=.8);const low=q.diagnostics().scale;
 for(let i=0;i<1500;i++)q.sample(now+=16.67,2);
 assert.ok(q.diagnostics().scale>low);for(let i=1;i<changes.length;i++)if(changes[i]>changes[i-1])assert.ok(changes[i]-changes[i-1]<.061);
});
test('manual global performance presets cap resolution without affecting the simulation',()=>{
 let mode='turbo',now=100;const updates=[];const q=createQualityGovernor(x=>updates.push(x),()=>mode);
 assert.equal(q.diagnostics().scale,.84);mode='stable';for(let i=0;i<1500;i++)q.sample(now+=16.67,1);
 assert.ok(q.diagnostics().scale<=.92);const previous=q.diagnostics().scale;q.reset();q.sample(now+=60000,200);assert.equal(q.diagnostics().scale,previous);
 q.destroy();q.sample(now+=33,99);assert.equal(q.diagnostics().scale,previous);
});
test('idle browser throttling does not blur an inexpensive scene',()=>{let now=100;const q=createQualityGovernor(()=>{});for(let i=0;i<1000;i++)q.sample(now+=33.34,1);assert.equal(q.diagnostics().scale,1)});
