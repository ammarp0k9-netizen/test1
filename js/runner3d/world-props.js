import {Batch} from './geometry.js';
import {vehicleKind} from './motion.js';
import {worlds} from './worlds.js';
import {beam} from './landscapes.js';

const liveries={
 volcano:['#a95839','#434047','#efac52'],forest:['#477052','#614b37','#d2ae73'],
 summit:['#c5663c','#47677b','#e9e5d7'],desert:['#b88b52','#665744','#d9c298'],
 harbor:['#3a727d','#414e5e','#d7a052'],neon:['#574778','#292c46','#65ddd7']
};
// All meshes start at their collision nose and extend away from the player.
export function worldVehicle(id,kind){
  const b=new Batch(true),[paint,frame,trim]=liveries[id],closed=['coach','freight','closed'].includes(kind);
  const spec=closed?{length:kind==='coach'?13.4:kind==='freight'?10:6.4,height:2.36,ramp:0}:vehicleKind[kind];
  const {length:l,height:h,ramp:r}=spec,body=l-r,mid=-(r+l)/2;
  b.box(0,.48,mid,1.67,.37,body,frame);
  for(const s of [-1,1])b.box(s*.83,.65,mid,.12,.15,body,trim);
  if(closed){
    const cab=Math.min(body*.31,2.75);
    b.box(0,.98,-cab/2,1.76,.73,cab,paint);
    b.box(0,1.64,-cab*.51,1.62,.66,cab*.91,'#526d77');
    b.box(0,1.99,-cab*.5,1.8,.16,cab,trim);
    b.box(0,1.65,-.06,.075,.59,.11,frame);
    const rear=body-cab,cz=-cab-rear/2;
    if(id==='forest'){
      for(const x of [-.51,0,.51])b.cylinder(x,1.31,cz,.31,.34,rear*.92,'#8b6848',9,Math.PI/2);
      for(const x of [-.25,.26])b.cylinder(x,1.77,cz,.29,.31,rear*.90,'#ad8657',9,Math.PI/2);
      for(const s of [-1,1])for(const f of [.21,.72])b.box(s*.86,1.54,-cab-rear*f,.095,1.45,.13,frame);
    }else if(id==='volcano'){
      b.box(0,1.26,cz,1.8,.70,rear,paint);
      for(let j=0;j<5;j++)b.oval(Math.sin(j*12.8)*.37,1.85,cz+rear*(j/5-.4),1.1,.99,rear*.32,j%2?'#463740':'#68454a');
      for(const s of [-1,1])b.box(s*.78,2.10,-cab-.2,.13,.9,.15,frame);
    }else if(id==='harbor'){
      b.box(0,1.6,cz,1.80,1.47,rear*.96,kind==='coach'?'#a15e49':'#4d8590');
      for(const s of [-1,1])for(let j=0;j<7;j++)b.box(s*.909,1.60,-cab-rear*(j+.5)/7,.044,1.33,.10,frame);
    }else if(id==='neon'){
      b.oval(0,1.48,cz,1.92,1.59,rear*1.03,paint);
      for(const s of [-1,1])b.box(s*.82,1.52,cz,.08,.14,rear*.84,trim);
    }else if(id==='desert'){
      b.box(0,1.10,cz,1.78,.72,rear,paint);b.oval(0,1.71,cz,1.85,1.1,rear*1.04,'#d2b98b');
      for(const f of [.18,.5,.82])b.box(0,1.59,-cab-rear*f,1.82,1.0,.095,'#907653');
    }else{
      b.box(0,1.5,cz,1.83,1.46,rear,trim);
      for(const s of [-1,1]){
        b.box(s*.925,1.56,cz,.05,.22,rear*.92,paint);
        b.box(s*.95,1.65,cz,.05,.64,.18,paint);
      }
      b.dome(0,2.28,-cab-.55,.19,.14,'#ffbe70');
    }
  }else{
    const underside=h-.11;
    b.box(0,(underside+.46)/2,mid,1.8,underside-.46,body,paint);
    b.box(0,h-.055,mid,1.87,.11,body,kind==='sand'?(id==='summit'?'#cbdee2':id==='volcano'?'#896651':trim):trim);
    for(const side of [-1,1]){
      if(kind==='bus')for(let j=0;j<6;j++)b.box(side*.911,h-.44,-r-body*(j+.5)/6,.045,.45,body*.115,'#4b6975');
      else if(id==='forest')b.cylinder(side*.86,h*.62,mid,.12,.12,body*.88,'#95744e',7,Math.PI/2);
      else for(const f of [.22,.52,.82])b.box(side*.912,h*.65,-r-body*f,.055,.18,body*.18,frame);
      if(id==='volcano'){
        for(const f of [.18,.42,.66,.88])b.box(side*.92,h*.65,-r-body*f,.079,h*.44,.13,frame,.22);
        b.box(side*.68,.94,-r+.08,.35,.32,.14,'#e2af57');
      }else if(id==='summit'){
        b.box(side*.86,.16,mid,.32,.11,body*.94,'#3d5868');
        b.box(side*.86,.25,-r-.12,.32,.12,.67,'#3d5868',-.33);
        b.box(side*.925,h*.54,mid,.055,.14,body*.62,'#eae0bb');
        b.box(side*.95,h*.55,mid,.055,h*.32,.16,'#eae0bb');
      }else if(id==='forest'){
        for(const f of [.20,.76])b.box(side*.918,h*.62,-r-body*f,.08,h*.56,.11,'#594636');
      }else if(id==='desert'){
        for(const f of [.24,.72])b.box(side*.90,.82,-r-body*f,.19,.39,.55,'#b19b6d');
        b.oval(side*.63,h*.78,-r-.12,.32,.35,.59,'#c1a77c');
      }else if(id==='harbor'){
        for(let j=0;j<8;j++)b.box(side*.92,h*.56,-r-body*(j+.5)/8,.06,h*.42,.10,frame);
        b.box(side*.67,h-.06,-r+.04,.29,.16,.12,'#e1ae61');
      }else if(id==='neon'){
        b.oval(side*.78,.55,mid,.41,.55,body*.86,'#686083');
        b.box(side*.92,.56,mid,.08,.08,body*.76,'#65e9df');
      }
    }
    if(id==='forest' && kind==='sand'){
      for(const x of [-.59,-.2,.2,.59])b.cylinder(x,h-.105,mid,.16,.17,body*.98,'#a78054',9,Math.PI/2);
    }
    if(id==='forest')for(const f of [.13,.36,.6,.83])b.box(0,h+.025,-r-body*f,1.7,.05,.13,'#a37c50');
    if(r){
      const angle=Math.atan2(h,r),len=Math.hypot(h,r);
      b.box(0,h*.5-.052,-r/2,1.8,.104,len,id==='forest'?'#886b47':paint,angle);
      for(const s of [-1,1])b.box(s*.82,h*.5,-r/2,.10,.08,len,trim,angle);
      for(const f of [.28,.62])b.box(0,h*f+.042,-r*f,1.43,.047,.16,trim,angle);
    }
  }
  for(const s of [-1,1]){
    b.box(s*.62,closed?.95:.72,-r+.055,.26,.15,.080,closed?'#ffe3a7':'#ef8662');
    if(id==='summit'||id==='volcano')b.box(s*.86,.37,mid,.25,.34,body*.82,frame);
    if(id==='neon')b.box(s*.92,.61,mid,.08,.10,body*.94,trim);
  }
  return b.mesh().geometry;
}

export function worldTunnel(id,portal=false){
  const b=new Batch(true),w=worlds[id],[paint,frame,trim]=liveries[id];
  if(portal){
    for(const x of [-3.36,-1.12,1.12,3.36])b.box(x,1.53,0,.16,3.06,.51,frame);
    b.box(0,3.43,0,7,.62,.51,paint);
    for(const x of [-2.24,0,2.24])b.box(x,3.52,.269,1.97,.46,.055,frame);
    if(id==='volcano'||id==='summit')for(let j=0;j<5;j++)b.oval(j*1.56-3.12,3.94,.01,1.88,.81,.75,w.edge);
    else if(id==='forest')for(const s of [-1,1]){beam(b,s*3.45,2.02,0,s*1.95,3.90,0,.27,'#71533a');b.oval(s*2.75,3.94,0,2.21,.86,1.11,'#547348');}
    else if(id==='desert'){b.box(0,3.97,0,7.60,.29,.84,'#d7b277');b.cylinder(0,4.24,.13,.39,.39,.18,'#d4a356',10,Math.PI/2);}
    else if(id==='harbor')for(let j=-3;j<=3;j++)b.box(j*.94,3.95,0,.22,.49,.38,'#d4a05a',0,0,-.48);
    else{b.box(0,3.94,.1,7.5,.13,.54,'#65e9df');for(const s of [-1,1])beam(b,s*3.45,2.42,.18,s*2.7,3.87,.18,.13,'#cf77aa');}
    return b.mesh().geometry;
  }
  const rock=id==='volcano'||id==='summit',wood=id==='forest',temple=id==='desert';
  const wall=rock?(id==='volcano'?'#4e3841':'#8cb7c8'):wood?'#534b39':temple?'#b48b61':frame;
  b.box(0,6.57,-4,11,.66,8.04,wall);
  if(id==='summit'||id==='neon'){
    b.arch(0,1.55,-1.15,4.37,4.66,.46,id==='summit'?'#b1d9e0':'#60577a');
    if(id==='neon')b.arch(0,1.55,-1.40,4.39,4.44,.07,'#65e9df');
    else for(const x of [-3.4,-2.7,2.9,3.6])b.cylinder(x,4.96,-1.25,.28,0,.65,'#bae7e6',5);
  }
  for(const s of [-1,1]){
    b.box(s*4.99,3.05,-4,.83,6.2,8.04,wall);
    if(rock){
      for(let j=0;j<3;j++)b.cylinder(s*(4.77+.12*(j%2)),2.85,-1.05-j*2.76,.73,.52,5.8,j%2?wall:w.edge,5,0,j);
      beam(b,s*4.47,4.41,-.35,s*2.70,6.16,-.35,.62,wall);
      if(id==='volcano'){
        b.oval(s*3.18,5.83,-2,2.58,1.27,3.6,'#523d46');
        for(const z of [-1.3,-5.4])beam(b,s*4.30,.61,z,s*4.38,1.35,z+.36,.065,'#ff9b45');
      }
      b.cylinder(s*4.28,id==='volcano'?.72:4.3,-3,.09,.24,.80,id==='volcano'?'#ff9b45':'#d1f2f1',5,0,0,s*.3);
    }else{
      for(const z of [-.5,-4.5]){
        if(wood)b.cylinder(s*4.55,2.85,z,.24,.34,5.7,'#695139',8);
        else b.box(s*4.55,2.85,z,.38,5.7,.51,temple?'#d3ac78':paint);
        beam(b,s*4.48,4.43,z,s*3.01,6.10,z,wood?.29:.24,trim);
        b.box(0,6.06,z,8.9,.30,.40,wood?'#806344':trim);
      }
      if(wood)for(const z of [-2,-5.7])b.oval(s*4.57,3.6,z,.55,1.3,1.91,'#43654a');
      if(wood){
        beam(b,s*4.44,2.33,-5.4,s*2.85,5.44,-4.7,.30,'#70573c');
        beam(b,s*2.85,5.44,-4.7,s*.65,5.83,-4.2,.23,'#806445');
        for(const z of [-1.2,-4.9])b.oval(s*2.47,5.94,z,3.55,.91,3.2,'#3f634a');
      }
      if(temple)for(let j=0;j<4;j++)b.box(s*4.55,2.88,-1.1-j*1.67,.06,.68,.26,'#5f827a');
      if(temple){
        b.cylinder(s*4.27,2.57,-2.5,.48,.54,5.1,'#c4a074',9);
        b.cylinder(s*4.27,5.12,-2.5,.77,.51,.39,'#d5b37b',9);
        b.box(s*4.42,3.84,-4,.20,.27,8,'#608780');
      }
      if(id==='harbor'){
        b.cylinder(s*4.19,4.12,-4,.16,.16,8,'#83908c',8,Math.PI/2);
        for(let j=0;j<5;j++)b.box(s*4.37,1.1,-.7-j*1.5,.12,2.11,.09,'#697a80');
        b.box(s*3.84,5.67,-3.4,.85,.15,1.42,'#ffe3a7');
      }
      if(id==='neon'||id==='harbor')b.box(s*4.49,2.7,-4,.1,.12,7.7,id==='neon'?'#64e3db':'#e4ae68');
    }
  }
  return b.mesh().geometry;
}

export function worldHazard(id,type){
  const b=new Batch(true),w=worlds[id],metal=w.trim,dark=w.edge;
  if(type==='signatureBase'){
    if(id==='harbor'){
      for(const s of [-1,1]){
        for(const z of [-.53,.53]){
          b.box(s*4.78,2.64,z,.21,5.28,.21,'#ac7c44');
          beam(b,s*4.78,1.6,z,s*4.78,3.28,-z,.13,'#b8874f');
        }
        beam(b,s*4.76,4.05,0,s*3.24,5.32,0,.19,'#816549');
      }
      b.box(0,5.38,0,10,.30,.43,'#d4a25c');
      b.box(0,5.58,0,10,.09,.48,'#4e5b60');
      for(let j=-3;j<=3;j++)b.box(j*1.18,5.39,.227,.22,.27,.07,'#545a56',0,0,-.34);
    }else if(id==='forest'){
      b.cylinder(-4.47,.54,0,.31,.55,1.08,'#735335',9);b.cylinder(-4.47,1.08,0,.29,.31,.11,'#c6a174',9);
    }else if(id==='desert'||id==='classic'){
      for(const s of [-1,1]){
        if(id==='forest'){b.cylinder(s*.95,1.24,0,.12,.22,2.49,'#70513b',8);b.oval(s*.93,.15,0,.43,.28,.72,'#678451');}
        else b.box(s*.94,1.47,0,.14,2.94,.34,id==='classic'?'#79573f':'#ad8255');
      }
      if(id==='desert'){
        b.box(0,4.28,0,2.19,.39,.75,'#ad835b');
        for(const s of [-1,1]){b.box(s*.98,2.1,0,.18,4.18,.53,'#bb986c');b.box(s*.98,3.92,0,.41,.22,.70,'#668780');}
        b.box(0,.031,1.22,1.64,.06,.65,'#b18e60');
      }
      if(id==='classic'){b.cylinder(0,3.03,0,.13,.13,2.13,'#ccaa78',8,0,0,Math.PI/2);}
    }else if(id==='neon'){
      b.box(0,.035,0,1.92,.07,.65,'#51506d');
      for(const x of [-.57,0,.57])b.cylinder(x,.10,0,.25,.27,.11,'#65e9df',8);
    }else if(id==='summit'){
      b.oval(0,.02,0,1.96,.10,1.15,'#91b9c5');
      for(const s of [-1,1])b.box(s*.92,.10,0,.17,.19,1.19,'#d2e5e7',0,s*.18);
    }
  }else if(type==='trolley'){
    b.box(0,5.46,0,.68,.36,.63,'#47575c');
    b.box(0,5.22,0,.52,.16,.56,'#d8a04f');
    for(const s of [-1,1])b.cylinder(s*.24,5.53,.31,.10,.10,.08,'#88908a',7,Math.PI/2);
  }else if(type==='hoist'){
    for(const x of [-.12,.12])b.box(x,-.5,0,.042,1,.045,'#49555b');
  }else if(type==='signature'){
    if(id==='classic'){
      b.box(0,2.04,0,2.04,1.88,.32,'#477b76');
      for(let j=0;j<7;j++)b.box(-.86+j*.285,1.99,.173,.15,1.76,.036,j%2?'#dfbb82':'#ad6552');
      for(const x of [-.24,.24])b.box(x*.85,2.12,.228,.59,.14,.05,'#fff0c7',0,0,Math.sign(x)*.50);
    }else if(id==='forest'){
      b.cylinder(0,4.48,0,.16,.31,8.96,'#826044',9);
      for(let j=0;j<4;j++){
        const y=7.92+j*.55,rad=1.01-j*.18;
        b.cylinder(0,y+.65,0,.07,rad,1.55,j%2?'#477651':'#345e45',9,0,j);
      }
      for(const k of [2.2,4.2,6.6])beam(b,0,k,0,.12,k+.70,.47,.13,'#795a40');
    }else if(id==='summit'){
      for(const [x,z,h,w] of [[-.56,.06,.47,.84],[.02,-.18,.58,1.07],[.57,.11,.39,.73]]){
        b.cylinder(x,h*.49,z,w*.34,w*.60,h,'#78aebe',5,.07,x*.81,x*.13);
        b.cylinder(x,h*.94,z,w*.28,w*.35,.13,'#e5f3eb',5,.07,x*.81,x*.13);
      }
    }else if(id==='desert'){
      b.box(0,2.02,0,1.91,1.82,.69,'#c39a66');
      for(const s of [-1,1])b.box(s*.25,1.75,.362,.57,.14,.048,'#507c77',0,0,s*.48);
      b.cylinder(0,2.43,.37,.22,.22,.07,'#e0bb78',9,Math.PI/2);
    }else if(id==='harbor'){
      // Underside at 1.02 m, between the rolling and standing silhouettes.
      b.box(0,1.74,0,1.86,1.44,1.30,'#a4533e');
      for(let j=-4;j<=4;j++)b.box(j*.19,1.74,.662,.062,1.29,.042,'#b9694e');
      for(const s of [-1,1]){
        b.box(s*.88,1.74,.683,.065,1.44,.065,'#e1b88b');
        beam(b,s*.76,2.50,0,s*.12,3.1,0,.056,'#44535a');
        for(const z of [-.59,.59])b.box(s*.84,2.43,z,.16,.13,.14,'#e2ad58');
        b.box(0,1.08,s*.66,1.88,.12,.08,'#593f37');
      }
      for(const x of [-.61,0,.61]){
        b.box(x,1.83,.703,.45,1.02,.048,'#423e3b');
        for(const y of [1.77,2.10])for(const s of [-1,1])
          b.box(x+s*.079,y-.10,.745,.073,.30,.055,'#ffe3a7',0,0,-s*.62);
      }
      b.box(0,2.49,0,1.74,.11,.58,'#c49154');
    }else{
      for(const x of [-.57,0,.57]){
        b.cylinder(x,.39,0,.21,.24,.71,'#596078',8);
        b.cylinder(x,.57,0,.224,.23,.11,'#65e9df',8);
        b.cylinder(x,.76,0,.205,.22,.08,'#ffd87a',8);
      }
    }
  }else if(type==='cart'){
    b.box(0,.68,0,1.67,1.32,1.4,dark);
    b.box(0,1.49,0,1.72,.32,1.43,metal);
    for(const s of [-1,1])b.box(s*.6,1.01,.723,.17,.85,.075,metal);
    if(id==='volcano'){
      for(const x of [-.46,0,.46])b.oval(x,1.73,-.05,.85,.67,.99,'#513941',0,x,.12);
      for(const x of [-.44,0,.44])b.box(x,.54,.73,.21,.12,.06,'#d59354');
    }else if(id==='forest'){
      for(const x of [-.50,0,.50]){b.cylinder(x,1.47,0,.29,.32,1.56,'#896444',8,Math.PI/2);b.cylinder(x,1.47,.79,.20,.19,.045,'#c79e67',8,Math.PI/2);}
    }else if(id==='summit'){
      b.box(0,1.68,0,1.79,.16,1.48,'#e8f0e8');b.box(0,.82,.728,.23,.66,.07,'#eddec3');b.box(0,.82,.75,.65,.20,.06,'#eddec3');
    }else if(id==='desert'){
      b.cylinder(0,1.55,0,.59,.71,.42,'#c3a16b',8);b.cylinder(0,1.80,0,.55,.56,.12,'#638a7c',8);
    }else if(id==='harbor'){
      b.cylinder(0,1.60,0,.52,.52,1.24,'#787260',8,0,0,Math.PI/2);
      for(const x of [-.62,.62])b.cylinder(x,1.6,0,.63,.63,.12,'#b28e5c',8,0,0,Math.PI/2);
    }else if(id==='neon'){b.oval(0,1.58,0,1.24,.73,1.15,'#536386');b.box(0,.83,.735,.91,.13,.07,'#65e9df');}
  }else{
    for(const s of [-1,1])b.box(s*.87,type==='barrier'?.34:1.33,0,.13,type==='barrier'?.68:2.66,.22,dark);
    const y=type==='barrier'?.57:type==='crossbar'?1.21:2.01,h=type==='awning'?2.01:type==='crossbar'?.43:.46;
    b.box(0,y,0,1.88,h,.28,metal);
    if(type==='awning'){
      b.box(0,y,.16,1.32,1.02,.05,dark);
      for(const k of [-.17,.19])for(const s of [-1,1])beam(b,s*.47,y+k+.14,.21,0,y+k-.12,.21,.13,'#ffe3a7',.055);
    }else for(const x of [-.52,0,.52])b.box(x,y,.155,.11,h*.76,.034,dark,0,0,-.43);
  }
  return b.mesh().geometry;
}
