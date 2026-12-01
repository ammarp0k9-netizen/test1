import {Batch} from './geometry.js';
import {vehicleKind} from './motion.js';

export function trafficGeometry(kind){
  const b=new Batch(true), timber='#9b6544', brass='#ddab61', iron='#344950', linen='#eed7aa';
  if(kind==='wheel'){
    b.cylinder(0,0,0,.34,.34,.15,'#364249',10,0,0,Math.PI/2);
    for(const side of [-1,1]){
      b.cylinder(side*.083,0,0,.21,.21,.025,brass,9,0,0,Math.PI/2);
      for(let j=0;j<3;j++)b.box(side*.102,0,0,.028,.032,.37,iron,j*Math.PI/3);
    }
  }else if(kind==='sand'||kind==='deck'){
    const sand=kind==='sand', {height:h,length:l,ramp:r}=vehicleKind[kind], bed=l-r;
    b.box(0,.52,-(l+r)/2,1.52,.33,bed,iron);
    b.box(0,h*.58,-(l+r)/2,1.79,h*.65,bed,sand?'#a97952':'#487a78');
    b.box(0,h-.066,-(l+r)/2,1.84,.132,bed,sand?'#d8ab68':timber);
    for(const side of [-1,1]){
      b.box(side*.91,h-.21,-(l+r)/2,.055,.10,bed,brass);
      for(let z=r+.35;z<l;z+=1.45)b.box(side*.913,.83,-z,.065,.69,.083,iron);
      b.box(side*.62,.88,-l-.01,.26,.16,.045,'#ffbe70');
    }
    if(sand){
      b.box(0,h/2-.055,-r/2,1.84,.10,Math.hypot(h,r),'#d6a463',Math.atan2(h,r));
      for(const side of [-1,1])b.box(side*.86,h/2-.04,-r/2,.09,.13,Math.hypot(h,r),timber,Math.atan2(h,r));
      for(let i=0;i<13;i++)b.oval(Math.sin(i*2.9)*.68,h-.01,-r-.23-i*.51,.22,.045,.16,'#e8c182');
    }else{
      for(let z=.35;z<l;z+=.72)b.box(0,h+.008,-z,1.72,.02,.035,'#c79a66');
    }
    b.box(0,.90,-l+.43,1.63,.52,.76,'#376965');
    b.box(0,1.03,-l+.02,1.37,.24,.04,'#719b9e');
    for(const side of [-1,1])b.box(side*.62,.72,-r+.018,.19,.12,.045,'#ef8662');
  }else if(kind==='van'){
    b.box(0,.54,-3.15,1.68,.35,5.8,iron);
    b.box(0,1.26,-3.45,1.78,1.38,4.65,'#b66d51');
    b.box(0,1.98,-3.45,1.83,.14,4.76,linen);
    b.box(0,1.17,-.76,1.62,1.10,1.27,'#477b77');
    b.box(0,1.46,-.10,1.39,.47,.05,'#547984');
    for(const side of [-1,1])b.box(side*.59,.90,-.085,.24,.18,.06,'#ffbe70');
  }else if(kind==='crossbar'){
    for(const side of [-1,1]){
      b.box(side*.92,.65,0,.12,1.3,.20,timber);
      b.box(side*.92,.06,0,.24,.12,.54,timber);
    }
    b.box(0,1.214,0,1.94,.432,.29,'#ad6048');
    for(const x of [-.64,-.32,0,.32,.64])b.box(x,1.22,.153,.079,.38,.025,linen,0,0,-.48);
  }else if(kind==='chest'||kind==='punishment'){
    const w=kind==='chest'?.68:1.76,h=kind==='chest'?.55:2.35;
    b.box(0,h/2,0,w,h,w*.78,kind==='chest'?timber:'#855041');
    for(const side of [-1,1])b.box(side*w*.33,h/2,0,.07,h+.014,w*.79,brass);
    b.box(0,h*.7,w*.40,w,.07,.07,brass);
    b.box(0,h*.51,w*.42,w*.18,w*.18,.06,kind==='chest'?'#ffcc78':'#edb06f',0,0,Math.PI/4);
  }else if(kind==='tunnel'){
    // Local front at zero; neighboring eight-metre vaults meet without a gap.
    for(const side of [-1,1]){
      b.box(side*4.72,2.9,-4,.65,5.8,8,'#b99580');
      b.box(side*4.34,1.18,-4,.13,.13,8,'#4c7978');
      b.box(side*4.34,.39,-4,.18,.78,8,'#90776b');
      b.box(side*4.3,2.7,-.28,.3,5.4,.55,'#d0af8d');
      b.box(side*4.08,2.5,-.28,.18,.40,.26,'#ffcc73');
      b.arch(side*4.34,2.3,-4.25,1.05,1.31,.13,'#ecd0a2',Math.PI/2);
    }
    b.box(0,5.82,-4,9.98,.44,8,'#997c70');
    b.box(0,5.46,-.27,9.13,.34,.53,'#e4bd93');
    b.box(0,-.008,-4,9,.018,8,'#c79f83');
  }else if(kind==='portal'){
    for(const side of [-1.5,-.5,.5,1.5])b.box(side*2.24,1.62,0,.18,3.24,.43,'#be9066');
    b.box(0,3.48,0,7.04,.56,.55,'#2e625f');
    for(let j=-1;j<=1;j++){
      b.arch(j*2.24,2.7,0,.99,1.13,.48,'#d5ae77');
      b.box(j*2.24,3.53,.30,1.95,.43,.04,'#294f51');
    }
  }else if(kind==='dust'){
    b.oval(0,0,0,1,.72,.92,'#e2bf85');
  }else if(kind==='star'){
    b.box(0,0,0,.14,.14,.05,'#ffd87a',0,0,Math.PI/4);
  }
  return b.mesh().geometry;
}
