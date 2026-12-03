// Each beat is read in order. Only the direction, phrase and lead vehicle vary.
// The third lane remains a grounded route even when both flankers are oncoming.
const phrases={
  approach:[['carrier','guide','bend','hurdles','scout'],['carrier','hurdles','bend','guide','hurdles','scout']],
  pressure:[['pair','channel','hurdles','carrier'],['pair','channel','carrier','hurdles','channel']],
  recovery:[['single','bend','guide'],['guide','bend','single','guide']]
};
const nextPhase={approach:'pressure',pressure:'recovery',recovery:'approach'};
export function nextBeat(s,world){
  const difficulty=Math.min(1,Math.max(0,(world-150)/1700));
  let p=s._phrase;
  if(!p || p.index===p.beats.length){
    const name=p?nextPhase[p.name]:'approach', variants=phrases[name];
    p=s._phrase={name,beats:variants[Math.floor(s._random()*variants.length)],index:0,
      mirror:s._random()<.5,turn:s._random()<.5?-1:1,low:s._random()<.5?'low':'overhead',
      companion:['wall','low','duckwall','overhead'][Math.floor(s._random()*4)]};
  }
  const beat=p.beats[p.index++];
  // The leading van clears the way for the next pair. Faster oncoming coaches
  // need more rollout before the encounter, even as subsequent beats tighten.
  const spacing=beat==='scout'?24+13*difficulty:p.name==='pressure'?20.5-6.5*difficulty:p.name==='recovery'?29-4*difficulty:19.2-3.4*difficulty;
  return {beat,phase:p.name,mirror:p.mirror,turn:p.turn,low:p.low,companion:p.companion,difficulty,gap:spacing+s._random()*2};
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
