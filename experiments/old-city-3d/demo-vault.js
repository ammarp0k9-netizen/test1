import {applyProfileIntent,treasureChests,TREASURE_CAPACITY,TREASURE_TYPES} from '../../js/profile-sync-policy.mjs';
export {TREASURE_CAPACITY,TREASURE_TYPES};
export function sandboxVault(storage){
  const key='lootlingua:old-city-3d:demo-vault:v2';
  let profile={};
  try{profile=JSON.parse(storage?.getItem(key)||'{}')||{};}catch{}
  function commit(intent,now){
    const result=applyProfileIntent(profile,intent,{now});
    if(!result.reason){profile=result.profile;try{storage?.setItem(key,JSON.stringify(profile));}catch{}}
    return result;
  }
  const day=now=>{const d=new Date(now);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
  return {
    list:()=>treasureChests(profile),
    available(now=Date.now()){
      const finds=profile.extraChestState?.runnerFinds;
      return treasureChests(profile).length<TREASURE_CAPACITY && !(finds?.day===day(now)&&finds.events.length>=2);
    },
    collect(runId,e,now=Date.now()){
      return commit({type:'treasure-runner',day:day(now),runId,pickupIndex:e.pickupIndex,kind:e.kind,distance:e.distance,
        eventId:'runner:'+runId+':'+e.pickupIndex,xpRoll:Math.random(),freezeRoll:Math.random(),coinRoll:Math.random()},now);
    },
    open(id,now=Date.now()){return commit({type:'treasure-open',chestId:id,eventId:'open:'+id},now);},
  };
}
