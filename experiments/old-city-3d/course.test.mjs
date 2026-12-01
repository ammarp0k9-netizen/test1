import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,step,action,rowAt,LANE,ROWS,STEP} from './course.js';

function advance(s,seconds){
  for(let t=0;t<seconds-STEP/2;t+=STEP)step(s,STEP);
}
test('jump is ballistic, ignores a second airborne press and releases on touchdown',()=>{
  const s=fresh();action(s,'jump');advance(s,.15);
  const vy=s.vy;action(s,'jump');assert.equal(s.vy,vy);
  let apex=0;
  while(s.y>0){step(s,STEP);apex=Math.max(apex,s.y);}
  assert.ok(apex>1.30&&apex<1.40);assert.ok(s.landing>0);
  action(s,'jump');assert.ok(s.vy>0);assert.equal(s.landing,0);
});
test('fast descent lands early and slide can be interrupted by a ground jump',()=>{
  const s=fresh();action(s,'jump');advance(s,.20);action(s,'down');
  assert.ok(s.vy<0);advance(s,.18);assert.equal(s.y,0);
  action(s,'down');assert.ok(s.roll>0);action(s,'jump');
  assert.equal(s.roll,0);assert.ok(s.vy>0);
});
test('a lane change is continuous, reversible and clamped',()=>{
  const s=fresh();action(s,'right');advance(s,.10);
  assert.ok(s.x>0&&s.x<LANE);action(s,'left');action(s,'left');action(s,'left');
  advance(s,.6);assert.equal(s.lane,-1);assert.ok(Math.abs(s.x+LANE)<.003);
});
test('obstacle volumes match jump, slide and lane choices',()=>{
  function encounter(kind,input){
    const s=fresh();s.rows=[{...rowAt(0),lanes:[null,kind,null],z:3.1}];
    if(input)action(s,input);advance(s,.64);return s.hit;
  }
  assert.equal(encounter('barrier'), 'barrier');assert.equal(encounter('barrier','jump'),null);
  assert.equal(encounter('awning'), 'awning');assert.equal(encounter('awning','down'),null);
  assert.equal(encounter('truck','jump'),'truck');assert.equal(encounter('cart','left'),null);
});
test('a continuous 3 km run recycles rows, awards each coin once and has an open route',()=>{
  const s=fresh();const collected=new Set();
  while(s.distance<3000){
    const row=s.rows.filter(r=>r.z>s.distance-2.2).sort((a,b)=>a.z-b.z)[0];
    if(s.lane!==row.coinLane)action(s,s.lane<row.coinLane?'right':'left');
    step(s,STEP);assert.equal(s.hit,null);
    for(const r of s.rows)for(let i=0;i<3;i++)if(r.collected&(1<<i))collected.add(r.index+'-'+i);
  }
  assert.equal(s.rows.length,ROWS);assert.equal(s.coins,collected.size);assert.ok(s.coins>350);
});
