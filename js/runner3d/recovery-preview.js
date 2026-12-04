import {fresh,step,STEP} from './course.js';

export const recoveryExamples=[
  {title:'صندوقان وممر جانبي',types:['wall','wall','low']},
  {title:'ستار يفرض التدحرج',types:['wall','duckwall','wall']},
  {title:'حاجز قصير',types:['wall','low','wall']},
  {title:'عارضة السوق',types:['wall','overhead','wall']}
];
// The paused round is never advanced. Drive a disposable round through the
// production collision code and draw it with the already allocated renderer.
export function exampleRound(index,assist,mapId='classic'){
  const s=fresh({words:[],random:()=>.5,autoRecovery:assist,mapId});
  s._pool.push(...s.entities.splice(0));s._nextRowAt=s._nextGateAt=s._nextMapAt=Infinity;s.chestsEnabled=false;
  recoveryExamples[index].types.forEach((type,lane)=>{
    const e=s._pool.pop();for(const k of Object.keys(e))delete e[k];
    Object.assign(e,{id:lane+1,kind:'obstacle',obstacleType:type,lane,z:17,length:0,resolved:false,row:1});s.entities.push(e);
  });
  return s;
}
export function recoveryPreview(view,onStatus){
  let index=0,assist=true,mapId='classic',frame=0,round,last=0,acc=0,active=false,status='';
  function reset(){
    round=exampleRound(index,assist,mapId);last=acc=0;status='';view.render(round,0,true,true);onStatus(recoveryExamples[index].title,'اقتراب');
  }
  function loop(now){
    if(!active)return;
    const dt=last?Math.min(.12,(now-last)/1000):0;last=now;acc+=dt;
    while(acc>=STEP){step(round,STEP);acc-=STEP;}
    const label=round.hearts===3?'اقتراب':round.impact&&round.elapsed<round.impact.freezeUntil?'اصطدام · خسر قلبًا':assist&&round.impact?.plan?'تنفيذ حركة التجاوز':assist?'استعادة التحكم':'ومض ومرور في الحارة نفسها';
    if(label!==status){onStatus(recoveryExamples[index].title,label);status=label;}
    view.render(round,dt);
    if(round.elapsed>3350)reset();frame=requestAnimationFrame(loop);
  }
  return {open(value,id='classic'){assist=value;mapId=id;active=true;reset();cancelAnimationFrame(frame);frame=requestAnimationFrame(loop);},
    option(value){assist=value;reset();},next(){index=(index+1)%recoveryExamples.length;reset();},
    close(){active=false;cancelAnimationFrame(frame);},resize(){if(active)view.render(round,0,false,true);}};
}
