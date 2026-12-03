import {newRound,move,perform,update} from './runner-rules.js';
import {districtAt} from './worlds.js';
export {LANE,STEP} from './motion.js';
export const words=[
  ['arch','قوس'],['market','سوق'],['bridge','جسر'],['lantern','فانوس'],['courtyard','فناء'],['palm','نخلة'],['roof','سطح'],['garden','حديقة'],['gate','بوابة'],['road','طريق'],['stone','حجر'],['merchant','تاجر']
].map(([word,meaning])=>({word,meaning}));
export function fresh(options={}){
  const s=newRound(options.words||words,options);
  s.answers=[];s.hit=null;s.regionEntry=0;s.daylight=1;
  return s;
}
export function action(s,key){
  if(key==='left'||key==='right')return move(s,s.lane+(key==='right'?1:-1));
  return perform(s,key);
}
export function step(s,dt){
  const previous=s.mapId,wasInDistrict=districtAt(s.distance,s.mapEntry);
  update(s,dt*1000);
  if(s.mapId!==previous)s.regionEntry=s.distance;
  else if(!wasInDistrict && districtAt(s.distance,s.mapEntry) && !s.gate && !s.mapTunnel)
    s.events.push({type:'district',mapId:s.mapId});
  // Visual time remains continuous through a tunnel.
  s.daylight=.5+.5*Math.cos(s.elapsed*Math.PI/65000);
  for(const e of s.events){
    if(e.type==='gate')s.answers.push({word:e.word,correct:e.correct,meaning:e.correctMeaning});
    if(e.type==='hit' && s.over)s.hit=e.cause;
  }
  return s;
}
