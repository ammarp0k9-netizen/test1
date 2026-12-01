export const LANE=2.24, UNIT=1.65, STEP=1/120;
export const tunes={
  soft:{rate:20,launch:8.1,rise:22,fall:27,dive:10,roll:.49},
  lively:{rate:29,launch:11.6,rise:39,fall:48,dive:15.5,roll:.38},
  sharp:{rate:38,launch:13.7,rise:55,fall:70,dive:20,roll:.29}
};
export const vehicleKind={sand:{height:1.55,length:12,ramp:4},deck:{height:1.38,length:11,ramp:0},closed:{height:2.75,length:6.4,ramp:0}};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function initializeBody(s,tuning=tunes.lively){
  Object.assign(s,{tuning,x:0,vx:0,y:0,vy:0,roll:0,landing:0,impactPower:0,grounded:true,diving:false,
    support:null,ground:0,phase:0,turn:0,contacts:0,steps:0,landSerial:0,latchedSurface:'stone'});
}
export function touchingLane(s,e,half){return Math.abs(s.x-(e.lane-1)*LANE)<half;}
export function surfaceAt(e,pos){
  const spec=vehicleKind[e.variant];if(!spec || pos<0 || pos>e.length)return 0;
  return spec.height*(spec.ramp?Math.min(1,pos/spec.ramp):1);
}
export function decorate(e,s){
  if(e.obstacleType!=='train')return;
  e.variant ||= e.safeRoute?'sand':['deck','closed','sand'][(e.id+e.row)%3] || 'sand';
  e.length=vehicleKind[e.variant].length;
  // World-space velocity, also shared by roof coins. The reserved escape lane is stationary.
  e.velocity ??= e.safeRoute?0:([-1.8,0,2.7,1.25][e.id%4]);
}
export function approachAllowed(s,lane,z){
  const arrival=z/Math.max(12,s.speed);
  return !s.entities.some(e=>{
    if(e.obstacleType!=='train'||e.lane!==lane)return false;
    const back=e.z+(e.velocity||0)*arrival+e.length;
    return back>z-s.speed*.42 && e.z+(e.velocity||0)*arrival<z+s.speed*.4;
  });
}
export function addIntro(s,add){
  const vehicle=(lane,z,variant,velocity,row)=>{
    const e=add({kind:'obstacle',obstacleType:'train',lane,z,variant,velocity,row,routeLane:1,safeRoute:lane===1});
    if(variant!=='closed')for(const offset of [1.5,3.7,5.9,8.1,10.1])add({kind:'coin',lane,z:z+offset,height:(surfaceAt(e,offset)+.65)/UNIT,velocity,carrier:e.id,row});
  };
  for(const z of [5,7.6,10.2,12.8,15.4,18,20.6])add({kind:'coin',lane:1,z,row:-4});
  vehicle(1,23,'sand',0,-3);vehicle(2,27,'closed',-1.8,-3);
  vehicle(1,39,'deck',0,-2);vehicle(0,49,'deck',1.25,-2);
  add({kind:'obstacle',obstacleType:'low',lane:1,z:64,row:-1,routeLane:2});
}
export function input(s,key){
  if(typeof key==='number'){
    if(key===s.lane)return false;
    const dir=Math.sign(key*LANE-LANE-s.x);
    s.lane=key;s.turn=dir;
    if(s.vx*dir<0)s.vx=0;
    return true;
  }
  if(key==='jump'&&s.grounded){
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
export function advanceBody(s,dt){
  const t=s.tuning,oldX=s.x,oldY=s.y,oldSupport=s.support;
  const off=s.x-(s.lane-1)*LANE,damp=Math.exp(-t.rate*dt),v=s.vx+t.rate*off;
  s.x=(s.lane-1)*LANE+(off+v*dt)*damp;s.vx=(s.vx-t.rate*v*dt)*damp;
  s.turn+=(clamp(s.vx/12,-1,1)-s.turn)*(1-Math.exp(-dt*21));
  s.roll=Math.max(0,s.roll-dt);s.landing=Math.max(0,s.landing-dt*8);
  let floor=0,support=null;
  for(const e of s.entities){
    if(e.kind!=='obstacle'||e.gateBarrier)continue;
    const train=e.obstacleType==='train', half=train?1.02:.98;
    if(!touchingLane(s,e,half))continue;
    const along=-e.z,inside=train?along>=0&&along<=e.length:along>=-.22&&along<=.35;
    if(!inside)continue;
    const deck=train?surfaceAt(e,along):0;
    const blocked=train?(e.variant==='closed'||s.y+.12<deck):
      e.obstacleType==='wall'?s.y<2.3:e.obstacleType==='low'?s.y<.78:tuckOf(s)<.72 && (e.obstacleType==='duckwall'||s.y<1.52);
    const cx=(e.lane-1)*LANE,entering=Math.abs(oldX-cx)>=half || s.sideBlock===e.id;
    if(blocked && entering && oldSupport!==e){
      const side=Math.sign(oldX-cx)||1;
      s.x=cx+side*(half+.002);s.vx=0;s.lane=clamp(e.lane+side,0,2);s.sideBlock=e.id;
      if(s.elapsed>=s._sideBumpUntil){
        s.impact={kind:'side',direction:-side,startedAt:s.elapsed,freezeUntil:s.elapsed+65,endAt:s.elapsed+325,applied:true};
        s._sideBumpUntil=s.elapsed+420;s.events.push({type:'side-bump'});
      }
      continue;
    }
    if(train && e.variant!=='closed' && deck>=floor && (e===oldSupport || oldY+.12>=deck)){
      floor=deck;support=e;
    }
  }
  if(oldSupport&&!support && s.grounded && oldY>.04){s.grounded=false;s.vy=0;}
  s.ground=floor;
  if(!s.grounded){
    s.vy-=(s.vy>0?t.rise:t.fall)*(s.diving?1.4:1)*dt;s.y+=s.vy*dt;
    if(s.vy<=0 && s.y<=floor+.001){
      s.y=floor;s.impactPower=s.diving?1:clamp(-s.vy/20,.30,.73);s.grounded=true;s.landing=1;s.landSerial++;
      if(s.diving)s.roll=t.roll;s.diving=false;s.vy=0;
    }
  }else s.y=floor;
  s.support=s.grounded?support:null;
  if(s.grounded)s.latchedSurface=support?.variant||'stone';
  const oldPhase=s.phase;
  s.phase+=dt*Math.min(19,10.4+s.speed*.30);
  if(s.grounded && !s.roll && Math.floor(oldPhase/Math.PI)!==Math.floor(s.phase/Math.PI))s.steps++;
}
