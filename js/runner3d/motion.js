export const LANE=2.24, UNIT=1.65, STEP=1/120;
export const bodyClearance=e=>e.obstacleType==='train'||e.obstacleType==='duckwall'?1.53:1.38;
export const tunes={
  soft:{rate:20,launch:8.1,rise:22,fall:27,dive:10,roll:.49},
  lively:{rate:29,launch:11.35,rise:35,fall:39,dive:15.5,roll:.57},
  sharp:{rate:38,launch:13.7,rise:55,fall:70,dive:20,roll:.29}
};
export const vehicleKind={sand:{height:1.55,length:12,ramp:4},bus:{height:2.05,length:15,ramp:5.1},car:{height:1.12,length:7.6,ramp:2.8},deck:{height:1.38,length:11,ramp:0},closed:{height:2.75,length:6.4,ramp:0}};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function initializeBody(s,tuning=tunes.lively){
  Object.assign(s,{tuning,x:0,vx:0,y:0,vy:0,roll:0,landing:0,impactPower:0,grounded:true,diving:false,
    support:null,roofOrigin:0,airCarry:0,previousX:0,laneTravel:null,ground:0,moveIntent:0,lastMoveAt:-1000,phase:0,turn:0,contacts:0,steps:0,landSerial:0,latchedSurface:'stone'});
}
export function touchingLane(s,e,half){return Math.abs(s.x-(e.lane-1)*LANE)<half;}
export function surfaceAt(e,pos){
  const spec=vehicleKind[e.variant];if(!spec || pos<0 || pos>e.length)return 0;
  if(e.variant==='closed' && e.convoy){
    if(e.mapId==='classic' && e.coach)return 2.415;
    const cab=e.mapId==='classic'?2.20:2.07;
    const bed={classic:2.04,forest:2.04,volcano:2.27,harbor:2.335,desert:2.23,neon:2.26,summit:2.23}[e.mapId]||2.23;
    return pos<Math.min(e.length*.31,2.75)?cab:bed;
  }
  return spec.height*(spec.ramp?Math.min(1,pos/spec.ramp):1);
}
export function canBoardFromRoof(s,e,pos){
  return e.convoy && (s.support===e || (s.support?s.ground:s.roofOrigin)>.4 &&
    s.y+.13>=surfaceAt(e,pos));
}
export function decorate(e,s){
  if(e.obstacleType!=='train')return;
  const roll=s._random();
  if(!e.variant && s.vehicleCount++%3===0){
    s.nextRoadVehicle=s.nextRoadVehicle==='bus'?'car':'bus';e.variant=s.nextRoadVehicle;
  }
  e.variant ||= e.safeRoute ? (roll<.4?'bus':roll<.7?'car':'sand') :
    (roll<.24?'bus':roll<.46?'car':roll<.66?'closed':roll<.84?'sand':'deck');
  e.length=e.coach?13.4:e.freight && e.variant==='closed'?10:vehicleKind[e.variant].length;
  e.velocity ??= (e.variant==='bus'||e.variant==='car') ? 2.7+s._random()*1.4 :
    (s._random()<.55?0:-1.4-s._random());
  e.cruise=e.velocity;e.wheelTravel=0;
}
// Distances are along the street, with positive velocity pointing away from the runner.
// Slow for the next bumper or roadblock before translating all bodies and their pickups.
export function advanceTraffic(s,dt){
  for(const car of s.entities){
    if(car.obstacleType!=='train'||!car.cruise)continue;
    const forward=car.cruise>0,dir=forward?1:-1;
    let speed=Math.abs(car.cruise)*(car.convoy?1:1+1.2*clamp((s.distance-180)/1650,0,1));
    if(car.pace){
      const nose=s.distance+car.z,tail=nose+car.length;
      for(const span of s._corridors[car.lane]){
        const gap=forward?span.from-tail:nose-span.to;
        if(forward?span.to>nose:span.from<tail)speed=Math.min(speed,Math.max(0,gap-.5)*1.6);
      }
      if(s.gate && forward && car.z<s.gate.z){
        speed=Math.min(speed,Math.max(0,s.gate.z-car.z-car.length-26)*1.4);
      }
    }
    for(const other of s.entities){
      if(other===car || other.kind!=='obstacle' || car.lane!==other.lane)continue;
      if(forward ? other.z<car.z : other.z>car.z)continue;
      const gap=forward?other.z-(car.z+car.length)-(car.after||0)-(other.before||0):
        car.z-(other.z+(other.length||0))-(car.before||0)-(other.after||0);
      const leading=Math.max(0,dir*(other.velocity||0));
      speed=Math.min(speed,leading+Math.max(0,gap-1.3)*1.2);
    }
    car.velocity=dir*speed;
  }
  for(const car of s.entities){
    if(car.obstacleType!=='train'||!car.cruise)continue;
    if(car.partnerId){
      const partner=s.entities.find(e=>e.id===car.partnerId);
      if(partner)car.velocity=Math.min(car.velocity,partner.velocity);
    }
    car.wheelTravel+=car.velocity*dt;
    for(const coin of s.entities)if(coin.carrier===car.id)coin.velocity=car.velocity;
  }
}
export function approachAllowed(s,lane,z){
  const arrival=z/Math.max(12,s.speed);
  return !s.entities.some(e=>{
    if(e.obstacleType!=='train'||e.lane!==lane)return false;
    const back=e.z+(e.velocity||0)*arrival+e.length;
    return back>z-s.speed*.42 && e.z+(e.velocity||0)*arrival<z+s.speed*.4;
  });
}
export function input(s,key){
  if(typeof key==='number'){
    if(key===s.lane)return false;
    const dir=Math.sign(key*LANE-LANE-s.x);
    s.moveIntent++;s.lastMoveAt=s.elapsed;s.lane=key;s.turn=dir;
    if(s.vx*dir<0)s.vx=0;
    return true;
  }
  if(key==='jump'&&s.grounded){
    s.roofOrigin=s.support?s.y:0;
    s.airCarry=s.support?.velocity||0;
    s.grounded=false;s.support=null;s.roll=0;s.diving=false;s.landing=0;s.vy=s.tuning.launch;return true;
  }
  if(key==='down'){
    if(!s.grounded){s.diving=true;s.vy=Math.min(s.vy,-s.tuning.dive);}
    else if(!s.roll)s.roll=s.tuning.roll;
    return true;
  }
  return false;
}
export function tuckOf(s){
  if(!s.roll)return 0;
  return Math.min(1,(s.tuning.roll-s.roll)/.035,s.roll/.055);
}
export function poseAt(s){
  const action=s.grounded?(s.roll?'slide':'run'):(s.diving?'fall':'jump');
  return {action,feet:s.y/UNIT,floor:s.ground/UNIT,top:s.y/UNIT+1-.57*tuckOf(s),lift:(s.y-s.ground)/UNIT};
}
export function advanceBody(s,dt,onSideContact){
  const t=s.tuning,oldX=s.x,oldY=s.y,oldSupport=s.support;
  s.previousX=oldX;
  const target=(s.lane-1)*LANE;
  if(target!==s.x){
    let move=s.laneTravel;
    if(!move || move.target!==target || Math.abs(s.x-move.last)>.002){
      const span=target-s.x, duration=5.08/t.rate*Math.sqrt(Math.max(.24,Math.abs(span)/LANE));
      move=s.laneTravel={target,from:s.x,span,duration,time:0,last:s.x,tangent:clamp(s.vx*duration/span,0,1.45)};
    }
    move.time+=dt;
    const u=Math.min(1,move.time/move.duration);
    const f=u*u*(3-2*u)+move.tangent*u*(1-u)*(1-u);
    move.last=s.x=u===1?target:move.from+move.span*f;
    s.vx=move.span*(6*u*(1-u)+move.tangent*(1-u)*(1-3*u))/move.duration;
  }else{s.laneTravel=null;s.vx=0;}
  s.turn+=(clamp(s.vx/12,-1,1)-s.turn)*(1-Math.exp(-dt*21));
  s.roll=Math.max(0,s.roll-dt);s.landing=Math.max(0,s.landing-dt*4.4);
  let floor=0,support=null;
  for(const e of s.entities){
    if(e.kind!=='obstacle'||e.gateBarrier||e.wide)continue;
    const train=e.obstacleType==='train', half=bodyClearance(e);
    if(train && Math.abs(s.x-(e.lane-1)*LANE)>1.01)e.frontEntry=false;
    if(!touchingLane(s,e,half))continue;
    const along=-e.z,inside=train?along>=0&&along<=e.length+.12:along>=-.25&&along<=(e.obstacleType==='wall'?.93:.39);
    if(!inside)continue;
    const deck=train?surfaceAt(e,along):0;
    const cx=(e.lane-1)*LANE, offset=oldX-cx;
    if(train && along<Math.max(.42,(s.speed-(e.velocity||0))*dt+.05) && Math.abs(s.x-cx)<.88)e.frontEntry=true;
    const origin=oldSupport?s.ground:s.roofOrigin;
    const sideEntry=train && !e.frontEntry && e!==oldSupport && e.variant!=='deck' &&
      (origin<.38 || (s.grounded ? origin+.22 : s.y+.13)<deck);
    // An aligned runner follows the ramp continuously, even when the height
    // gained within a physics tick exceeds ordinary roof landing tolerance.
    const onRamp=train && s.grounded && e.frontEntry && vehicleKind[e.variant]?.ramp>0 &&
      along<=vehicleKind[e.variant].ramp+.45 && (oldSupport===e || along<.5);
    const blocked=train?(e.variant==='closed'&&!canBoardFromRoof(s,e,along)||!onRamp&&s.y+.12<deck||sideEntry):
      e.obstacleType==='wall'?s.y<2.3:e.obstacleType==='low'?s.y<.78:tuckOf(s)<.72 && (e.obstacleType==='duckwall'||s.y<1.52);
    const entering=Math.abs(offset)>=half || s.sideBlock===e.id ||
      (Math.abs(offset)>.72 && (sideEntry||offset*s.vx<-1));
    if(blocked && entering && oldSupport!==e){
      const side=Math.sign(offset)||1;
      s.x=cx+side*(half+.002);s.vx=0;s.lane=clamp(e.lane+side,0,2);s.sideBlock=e.id;
      if(e.lastBumpIntent!==s.moveIntent){
        e.lastBumpIntent=s.moveIntent;onSideContact?.(s,-side);
      }
      continue;
    }
    if(train && !blocked && Math.abs(s.x-cx)<.96 && deck>=floor && (onRamp || e===oldSupport || oldY+.12>=deck)){
      floor=deck;support=e;
    }
  }
  if(oldSupport && s.grounded && oldY-floor>.11){
    s.grounded=false;s.runOff=true;s.roofOrigin=oldY;s.vy=1.05;s.airCarry=oldSupport.velocity||0;
  }
  s.ground=floor;
  if(!s.grounded){
    const gravity=s.roofOrigin>.4 && s.runOff && !s.diving?26:(s.vy>0?t.rise:t.fall);
    s.vy-=gravity*(s.diving?1.4:1)*dt;s.y+=s.vy*dt;
    if(s.vy<=0 && s.y<=floor+.001){
      s.y=floor;s.impactPower=s.diving?1:clamp(-s.vy/20,.30,.73);s.grounded=true;s.landing=1;s.landSerial++;
      s.hardLanding=s.diving;s.airCarry=0;s.runOff=false;
      if(s.diving)s.roll=t.roll;s.diving=false;s.vy=0;
    }
  }else s.y=floor;
  s.support=s.grounded?support:null;
  if(s.grounded)s.roofOrigin=support?floor:0;
  if(s.grounded)s.latchedSurface=support?.variant||'stone';
  const oldPhase=s.phase;
  s.phase+=dt*(9.4+Math.min(32,s.speed)*.145);
  if(s.grounded && !s.roll && Math.floor(oldPhase/Math.PI)!==Math.floor(s.phase/Math.PI))s.steps++;
}
