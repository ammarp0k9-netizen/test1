// Each beat is read in order. Only the direction, phrase and lead vehicle vary.
// The third lane remains a grounded route even when both flankers are oncoming.
const phrases={
  approach:[['carrier','guide','bend','hurdles','scout'],['carrier','hurdles','bend','guide','hurdles','scout']],
  pressure:[['pair','transfer','chase','hurdles','channel'],['pair','transfer','chase','channel','carrier','hurdles']],
  recovery:[['single','bend','guide'],['guide','bend','single','guide']]
};
const nextPhase={approach:'pressure',pressure:'recovery',recovery:'approach'};
export function nextBeat(s,world,indoor=false){
  const difficulty=Math.min(1,Math.max(0,(world-150)/1700));
  let p=s._phrase;
  if(!p || p.index===p.beats.length){
    const name=p?nextPhase[p.name]:'approach', variants=phrases[name];
    p=s._phrase={name,beats:variants[Math.floor(s._random()*variants.length)],index:0,
      mirror:s._random()<.5,turn:s._random()<.5?-1:1,low:s._random()<.5?'low':'overhead',
      companion:['wall','low','duckwall','overhead'][Math.floor(s._random()*4)]};
  }
  let beat=p.beats[p.index++];
  if(difficulty<.20 && beat==='transfer')beat='guide';
  if(difficulty<.20 && beat==='chase')beat='carrier';
  const setup=beat==='scout'||beat==='transfer';
  // Allow the next vehicles to travel towards the player before they reach
  // the previous crossing. Faster traffic covers more street in that time.
  const runnerSpeed=Math.min(32,14+world/70), cruise=4.6+12.2*difficulty;
  const rollout=130*cruise/(runnerSpeed+cruise);
  let spacing=19.2-3.4*difficulty;
  if(setup)spacing=indoor?22:rollout+19;
  else if(beat==='pair')spacing=25.5-7.3*difficulty;
  else if(p.name==='pressure')spacing=20.5-6.5*difficulty;
  else if(p.name==='recovery')spacing=30-1.5*difficulty;
  return {beat,phase:setup?'approach':p.name,mirror:p.mirror,turn:p.turn,low:p.low,companion:p.companion,difficulty,cruise,gap:spacing+s._random()*2};
}

// Includes the body ends, the distance to start the action and its recovery.
// Store these metres on each entity so traffic braking uses the same space
// that the generator checked, even after the runner passes the action point.
export function actionSpace(type,speed){
  if(type==='low'||type==='overhead')return {before:2+speed*.36,after:2+speed*.53};
  if(type==='duckwall')return {before:2+speed*.23,after:2+speed*.40};
  if(type==='carrier')return {before:2.0,after:2+speed*.46};
  return {before:2,after:2};
}

// A reservation describes a walkable interval in street coordinates. Adjacent
// intervals merge, so even an indefinitely straight corridor stays bounded.
export function reserve(s,lane,from,to){
  const intervals=s._corridors[lane],last=intervals.at(-1);
  if(last && from<=last.to){last.to=Math.max(last.to,to);return;}
  intervals.push({from,to});
}
export function intersects(s,lane,from,to){
  return s._corridors[lane].some(span=>from<span.to && to>span.from);
}
