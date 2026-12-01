export const LANE = 2.24;
export const STEP = 1/120;
export const SPACING = 17;
export const START = 27;
export const ROWS = 7;
export function slideAmount(remaining) {
  return Math.min(1,Math.max(0,(.62-remaining)/.055),Math.max(0,remaining/.085));
}
const patterns=[
  [null,'barrier','truck'],['truck',null,'cart'],[null,'awning','truck'],
  ['barrier','cart',null],[null,'truck','barrier'],['awning',null,'cart'],
  ['truck','barrier',null],[null,'cart','awning'],['cart',null,'barrier'],
];
export const dimensions={
  barrier:{half:.86, depth:.30, height:.82},
  cart:{half:.81, depth:.94, height:1.48},
  truck:{half:.93, depth:2.14, height:2.56},
  awning:{half:1.03,depth:.30,clearance:1.09},
};
export function rowAt(index) {
  const i=index%patterns.length, types=patterns[i];
  const reverse=Math.floor(index/patterns.length)%2;
  const lanes=reverse?[types[2],types[1],types[0]]:types;
  return {index,z:START+index*SPACING,lanes,coinLane:lanes.indexOf(null)-1, collected:0};
}
export function fresh() {
  return {distance:0,speed:9.4,lane:0,x:0,vx:0,y:0,vy:0,roll:0,landing:0,phase:0,
    coins:0,hit:null,rows:Array.from({length:ROWS},(_,i)=>rowAt(i))};
}
export function action(s,key) {
  if(s.hit)return;
  if(key==='left'||key==='right') s.lane=Math.max(-1,Math.min(1,s.lane+(key==='left'?-1:1)));
  if(key==='jump' && s.y===0 && s.vy===0) {s.vy=7.55;s.roll=0;s.landing=0;}
  if(key==='down'){
    if(s.y>0 || s.vy>0) s.vy=Math.min(s.vy,-6.8);
    else if(!s.roll) s.roll=.62;
  }
}
export function step(s,dt) {
  if(s.hit)return;
  s.speed=9.4+Math.min(4,s.distance/175);
  s.distance+=dt*s.speed; s.phase+=dt*(8.95+s.speed*.29);
  // Exact critically damped response, including reversal midway between lanes.
  const offset=s.x-s.lane*LANE, rate=19, damp=Math.exp(-rate*dt), v=s.vx+rate*offset;
  s.x=s.lane*LANE+(offset+v*dt)*damp; s.vx=(s.vx-rate*v*dt)*damp;
  s.roll=Math.max(0,s.roll-dt); s.landing=Math.max(0,s.landing-dt*7);
  if(s.y>0 || s.vy!==0){
    s.vy-=20.8*dt; s.y+=s.vy*dt;
    if(s.y<=0){s.y=0;s.vy=0;s.landing=1;}
  }
  for(let i=0;i<s.rows.length;i++){
    let row=s.rows[i];
    if(row.z-s.distance < -11){row=s.rows[i]=rowAt(row.index+ROWS);}
    const forward=row.z-s.distance;
    if(forward>10 || forward< -3.1)continue;
    for(let coin=0;coin<3;coin++){
      const dz=forward-2.1-coin*2.55, bit=1<<coin;
      if(!(row.collected&bit) && Math.abs(dz)<.55 && Math.abs(s.x-row.coinLane*LANE)<.59 && s.y<1.07){
        s.coins++;row.collected|=bit;
      }
    }
    for(let lane=0;lane<3;lane++){
      const type=row.lanes[lane]; if(!type)continue;
      const box=dimensions[type];
      if(Math.abs(forward)>box.depth+.12 || Math.abs(s.x-(lane-1)*LANE)>box.half+.19)continue;
      const playerTop=s.y+1.65-.81*slideAmount(s.roll);
      if(box.clearance ? playerTop>box.clearance : s.y<box.height-.035) {
        s.hit=type;return;
      }
    }
  }
}
