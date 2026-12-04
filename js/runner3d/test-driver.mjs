// Test driver uses only the public inputs, remaining travel time and visible obstacles.
export function steer(s){
  const lane=s.lane+1;
  if(s.gate && !s.gate.locked && s.gate.at>=0 && s.gate.at<28)
    return lane===s.gate.correct?null:lane<s.gate.correct?'right':'left';
  const hazards=s.entities.filter(e=>!e.gate);
  const travel=e=>e.z/Math.max(8,s.speed-(e.velocity||0));
  const near=hazards.filter(e=>travel(e)>.005 && travel(e)<1.3).sort((a,b)=>travel(a)-travel(b))[0];
  if(!near)return null;
  const at=travel(near), group=hazards.filter(e=>Math.abs(travel(e)-at)<.30);
  const heights={car:1.12,bus:2.05,sand:1.55,deck:1.38,closed:Infinity};
  const busy=l=>hazards.some(e=>e.lane===l && e.kind==='train' && s.y+.13<heights[e.variant] &&
    e.z<(s.speed-(e.velocity||0))*.14 && e.z+e.length>0);
  const reachable=l=>{
    for(let next=lane;next!==l;){next+=Math.sign(l-next);if(busy(next))return false;}
    return true;
  };
  const riding=hazards.some(e=>e.kind==='train' && e.variant!=='closed' && e.lane===lane && e.z<.65 && e.z+e.length>0);
  const cost=l=>{
    let score=Math.abs(l-lane)*.55+(reachable(l)?0:30);
    for(const e of group.filter(e=>e.lane===l)){
      // Exercise optional ramps on clear approaches as well as the street route.
      if(e.kind==='train')score+=['sand','bus','car'].includes(e.variant)?(riding||s.dizzy?0:-.85):e.variant==='deck'?1.8:8;
      else score+=e.kind==='wall'?8:1.4;
    }
    for(const e of hazards)if(e.lane===l && travel(e)>at+.30 && travel(e)<at+.82)score+=.38;
    return score;
  };
  let best=lane;for(const l of [0,1,2])if(cost(l)<cost(best)-.01)best=l;
  if(best!==lane && at>.15 && (!s.dizzy || at>.30 && reachable(best) && group.some(e=>e.lane===lane && (e.kind==='wall' || e.variant==='closed'))))return lane<best?'right':'left';
  const e=group.find(e=>e.lane===lane);if(!e)return null;
  const cross=travel(e);
  if(cross>.12 && cross<.27 && s.grounded && (e.kind==='low'||e.variant==='deck'))return 'jump';
  if(cross>.075 && cross<.22 && !s.roll && (e.kind==='overhead'||e.kind==='duckwall'))return 'down';
  return null;
}
export function observation(s){
  const g=s.gate;
  return {lane:s.lane-1,speed:s.speed,y:s.y,grounded:s.grounded,roll:s.roll,dizzy:s.elapsed<s.dizzyUntil,gate:g?{at:g.z,correct:g.correctLane,locked:g.entryLane!=null}:null,
    entities:s.entities.filter(e=>e.kind==='obstacle').map(e=>({lane:e.lane,kind:e.obstacleType,variant:e.variant,z:e.z,length:e.length,velocity:e.velocity,gate:e.gateBarrier,row:e.row}))};
}
