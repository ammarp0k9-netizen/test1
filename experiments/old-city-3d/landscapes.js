import {Batch} from './geometry.js';
import {Vector3,Quaternion,Euler,BufferGeometry,Float32BufferAttribute} from './vendor/three.module.min.js';
import {worlds} from './worlds.js';

const up=new Vector3(0,1,0),delta=new Vector3(),q=new Quaternion(),angles=new Euler();
export function beam(b,x,y,z,X,Y,Z,width,color,depth=width){
  delta.set(X-x,Y-y,Z-z);const length=delta.length();if(length<.001)return;
  q.setFromUnitVectors(up,delta.normalize());angles.setFromQuaternion(q);
  b.box((x+X)/2,(y+Y)/2,(z+Z)/2,width,length,depth,color,angles.x,angles.y,angles.z);
}
function rng(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);}
function stone(b,x,y,z,size,color){
  b.oval(x,y,z,size*1.4,size*.92,size,color,.24,x*.64,.17);
}
// Uneven branch tips break the regular cone silhouette even at the lowest LOD.
function crownTier(){
  const points=[],N=16;
  const rim=j=>{const a=j*2*Math.PI/N,r=(j%2?.66:1)*(.95+.08*Math.sin(5*a+.4));return [r*Math.cos(a),j%2?.02:-.14+.04*Math.cos(3*a),r*Math.sin(a)];};
  for(let j=0;j<N;j++){const a=rim(j),b=rim((j+1)%N);points.push(...a,.035,.96,-.03,...b,...a,...b,0,.18,0);}
  const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(points,3));g.computeVertexNormals();return g;
}
const foliage=crownTier();
function pine(b,x,y,z,h,green,lean=0){
  const w=h*(.18+.045*Math.sin(x*2.1));
  b.cylinder(x,y+h*.27,z,.047*h,.081*h,h*.55,'#594b3a',7,.02,.3,lean*.035);
  for(let k=0;k<4;k++){
    const f=k*.145,rad=w*(1-.195*k);
    b.part(foliage,x+lean*(.42+f),y+h*(.27+f),z,rad,h*(.40-.034*k),rad,green[Math.min(2,k)],0,x+k*1.31,lean*.056);
  }
}
const cypress=['#274e43','#36674d','#487b53'],spruce=['#305351','#537577','#9eb8b7'];
function ruin(b,x,z,h){
  b.box(x,.22,z,1.9,.44,1.8,'#a47850');
  b.cylinder(x,h*.49,z,.53,.79,h, '#be925f',8,0,.35);
  for(const f of [.16,.78,.88])b.cylinder(x,h*f,z,.75,.76,.18,'#90684b',8,0,.35);
  b.box(x,h,z,1.79,.39,1.65,'#dac091');
}
function container(b,x,y,z,w,h,d,paint){
  b.box(x,y+h*.5,z,w,h,d,paint);
  for(const side of [-1,1]){
    for(const f of [-.39,-.19,.01,.21,.41])b.box(x+side*w*.502,y+h*.51,z+d*f,.065,h*.86,.09,'#53616a');
    b.box(x+side*w*.42,y+h*.51,z+d*.504,.096,h*.86,.07,'#b9ad91');
  }
}
function crane(b,x,z,side){
  const gold='#c48a45',steel='#52616a';
  b.box(x,4.5,z,.65,9,.77,gold);b.box(x-side*2.8,8.9,z,7.3,.35,.55,gold);
  beam(b,x,11.1,z,x-side*5.8,8.9,z,.14,steel);
  for(let k=0;k<4;k++){
    const left=x-side*(k*1.35),right=left-side*1.35;
    beam(b,left,8.94,z,right,9.64,z,.088,gold);beam(b,left,9.62,z,right,9.62,z,.10,gold);
  }
  beam(b,x,7.4,z,x,11.2,z,.26,gold);
  beam(b,x-side*4.8,8.7,z,x-side*4.8,5.3,z,.065,steel);
  b.box(x-side*4.8,5.20,z,.42,.24,.32,steel);b.box(x,6.8,z,1.58,1.0,1.22,'#768885');
}
function volcano(b,i,d,alt,r){
  for(const s of [-1,1]){
    for(let n=0;n<4;n++){
      const x=s*(alt?5.2+r()*1.2:5.8+r()*2.4),z=-8+n*4.4,h=alt?2+r()*3:2.4+r()*5.3;
      const top=alt?-.6+r()*1.0:h*.55;
      b.cylinder(x,top-h/2,z,1.1+r()*.6,1.6+r(),h,['#543f48','#493943','#644b4e'][n%3],6,0,r());
      if(!alt && n%2===0){
        b.cylinder(x+.13,top+.07,z,.78,.92,.14,'#965a48',6);
        if(d)for(let k=0;k<3;k++)stone(b,x+s*(.8+.4*k),.1,z-.8+k*.7,.5+.3*r(),k%2?'#6c5151':'#7e5a50');
      }
    }
    if(!alt){
      b.oval(s*14,.2,0,18,8,23,'#59404b',0,i);
      // Columnar basalt grows in clusters, with staggered, broken hexagonal caps.
      const outcrop=s*(7.9+r()*1.8),cz=i%2?4.8:-4.1;
      for(let k=0;k<4+d*2;k++){
        const x=outcrop+s*(k%3)*.84,z=cz+Math.floor(k/3)*.82+(k%2)*.35;
        const h=1.05+(k%3)*.57+r()*1.42;
        b.cylinder(x,h/2,z,.41,.54,h,k%2?'#504553':'#634b50',6,0,.30);
        b.cylinder(x,h+.037,z,.38,.41,.074,'#a17262',6,0,.30);
      }
      if(i%3===1){
        const x=s*5.75;
        b.cylinder(x,.25,3,.64,.9,.55,'#47373e',7);
        b.cylinder(x,.53,3,.39,.44,.046,'#ff9b45',7);
        for(let k=0;k<3;k++)stone(b,x+s*(.43+k*.32),.16,3.24+k*.20,.49,'#8b6959');
      }
      if((i+(s>0?2:0))%5===2){
        // A geothermal bore on the shoulder gives the mining vehicles a home.
        const x=s*6.30,z=-3.45;
        b.cylinder(x,.39,z,.86,1.12,.78,'#544750',7);
        b.cylinder(x,.82,z,.75,.77,.10,'#a67755',7);
        for(const f of [-1,1])beam(b,x+f*.71,.81,z,x+f*.17,4.30,z,.14,'#a47d61');
        for(let k=0;k<3;k++){
          const a=.68-.14*k,h=1.02+.90*k;
          beam(b,x-a,h,z,x+a-.11,h+.76,z,.077,'#826c61');
        }
        b.box(x,3.86,z,.41,.39,.46,'#514c50');
        b.cylinder(x,2.18,z,.081,.081,2.75,'#b49b79',7);
        b.cylinder(x+s*.89,.46,z+2.03,.24,.24,3.92,'#695b59',7,Math.PI/2);
        if(d)for(const offset of [.72,2.72])b.cylinder(x+s*.89,.46,z+offset,.29,.29,.14,'#ae815a',8,Math.PI/2);
      }
    }else{
      for(const z of [-6.1,3.6]){
        const x=s*(8+r()*3);
        b.cylinder(x,-3.19,z,.42,.96,2.8,'#4e3e46',6,0,.3);
        if(d)b.cylinder(x+s*.65,-3.47,z-.33,.29,.56,1.9,'#634b50',6);
      }
    }
    if(d && i%2===0){
      b.cylinder(s*7.9,1.2,3,1.2,2,2.4,'#45353e',7);
      b.cylinder(s*7.9,2.39,3,.72,.75,.05,'#ff9b45',7);
    }
  }
  for(let j=0;j<10;j++){
    const x=(r()-.5)*8.6,z=(r()-.5)*17;
    b.box(x,.017,z,.06+r()*.09,.014,.45+r()*1.1,'#79514b',0,r()*2-.9);
  }
  if(alt){
    for(let j=0;j<6;j++)b.box(0,-.25,-7.5+j*3,9.35,.53,2.91,j%2?'#493a42':'#53434a');
    for(const s of [-1,1])b.cylinder(s*3.9,-3.2,0,.86,1.6,6.4,'#49363e',6);
    if(d)for(const s of [-1,1]){
      b.cylinder(s*4.48,.47,-4,.31,.50,.95,'#594248',6);
      b.cylinder(s*4.48,1.04,-4,.13,.23,.24,'#ff9b45',6);
    }
  }
}
function forest(b,i,d,alt,r){
  if(alt){
    for(let j=0;j<12;j++)b.box(0,-.10,-8.25+j*1.5,9.25,.21,1.46,j%3?'#9e7950':'#896742');
    for(const s of [-1,1]){
      for(const z of [-8.9,0,8.9])b.cylinder(s*4.74,.48,z,.09,.12,1,'#6d5139',7);
      for(const z of [-8.9,0]){
        beam(b,s*4.74,.89,z,s*4.74,.66,z+4.45,.065,'#b99d6e');
        beam(b,s*4.74,.66,z+4.45,s*4.74,.89,z+8.9,.065,'#b99d6e');
      }
      beam(b,s*3.95,-6,-6,s*3.95,-.17,2,.34,'#604c38');
    }
  }else{
    for(const s of [-1,1]){
      b.box(s*3,.008,0,.22,.011,18,'#71563d');
      for(let j=0;j<5;j++)stone(b,s*(4.6+r()*1.8),.05,r()*17-8,.41+r()*.85,'#72815a');
    }
  }
  for(const s of [-1,1]){
    const base=alt?-5.8:0;
    // A staggered silhouette behind the modeled trees fills gaps with two faces per tree.
    for(let j=0;j<12;j++){
      const x=s*(13+r()*5),z=-9+j*1.58,h=6+r()*4,w=1.12+r()*.6;
      const a=[x,base-.35,z-w],q=[x,base-.35,z+w],tip=[x+s*.18,base+h,z];
      if(s>0)b.triangle(a,q,tip,'#315542');else b.triangle(q,a,tip,'#355b47');
      const near=[x-w,base-.35,z],far=[x+w,base-.35,z];
      b.triangle(near,far,tip,'#3e674b');
    }
    b.oval(s*11,base-1,0,14,3.1,22,'#536e46');
    for(let j=0;j<3+d;j++){
      const x=s*(j<2?6.1+r()*1.5:9+r()*6),z=(j<2?j*9-5:r()*18-9)+r()*2;
      pine(b,x,base,z,(alt?10:7)+r()*4,cypress,(r()-.5)*.8);
      if(d && j<2){
        b.oval(x,base+.46,z,1.86,.93,1.8,'#637e4a');stone(b,x+s*1.3,base+.3,z+2,1.3,'#748268');
        for(let k=0;k<4;k++){
          const a=k*1.58+x;
          b.oval(s*5.0+Math.cos(a)*.23,base+.37,z+Math.sin(a)*.30,.25,.11,1.14,'#61894b',-.42,a);
          beam(b,x,base+.62,z,x+Math.sin(a)*.74,base+.05,z+Math.cos(a)*.73,.12,'#66513b');
        }
      }
    }
    if(!alt&&i%3===1){
      beam(b,s*5.68,.43,-3,s*6.34,.50,1.6,.64,'#6c503b');
      b.cylinder(s*6.34,.50,1.61,.29,.29,.085,'#b99262',9,Math.PI/2);
      b.cylinder(s*6.34,.50,1.67,.15,.15,.024,'#906e4c',8,Math.PI/2);
    }
    if(d&&i%2===0)for(let k=0;k<3;k++){
      const x=s*(4.62+.22*k),z=-2.2+k*.61;
      b.cylinder(x,base+.17,z,.047,.068,.33,'#d9c6a1',6);
      b.dome(x,base+.32,z,.18,.10,'#bb7959');
    }
  }
}
function summit(b,i,d,alt,r){
  for(const s of [-1,1]){
    if(alt){
      // Continuous glacier with a recessed blue crevasse. Share edge
      // heights between consecutive 18 m chunks, including the wrap.
      const section=[[4.82,-.58],[6.4,-1.08],[8.0,-1.53],[8.55,-3.65],[9.24,-3.82],[9.85,-1.72],[15,-2.32],[22,-1.50],[38,.05],[65,.6]];
      const vertex=(k,z)=>{
        const [x,y]=section[k],a=(i*18-z)*Math.PI/72;
        return [s*(x+.29*Math.sin(a*4+k)),y+.31*Math.sin(3*a+k*.6),z];
      };
      for(let k=0;k<section.length-1;k++)for(const z of [-9,-3,3]){
        const a=vertex(k,z),c=vertex(k,z+6),e=vertex(k+1,z+6),f=vertex(k+1,z);
        const color=['#c4dbe0','#abd0db','#76acbf','#4e91a8','#81b9c9','#b6d8df','#d2e4e7','#bbd5dd','#d0e1e3'][k];
        if(s>0){b.triangle(a,c,f,color);b.triangle(c,e,f,color);}
        else{b.triangle(a,f,c,color);b.triangle(c,f,e,color);}
      }
    }
    if(!alt)b.oval(s*11,-.32,0,19,4.2,22,'#c4d9dc');
    for(let j=0;j<3;j++){
      const x=s*(alt?6.0+r()*2:9+r()*5),z=-7+6*j,h=3+r()*5;
      if(alt){
        const tilt=s*(.16+.045*j),height=1.62+h*.18;
        b.cylinder(x,-1.51,z,.24,1.04,height,'#84bfce',5,.18,s*.55,tilt);
        b.oval(x+s*3.7,-1.78,z,3.9,.72,4.7,'#a5d4df',.12,.3,tilt);
        if(d)beam(b,x+s*3.9,-1.43,z-.67,x+s*3.38,-1.44,z+.78,.058,'#76aebf');
      }else{
        const yaw=r()*2, join=h*.64,neck=h*.54*.36;
        b.cylinder(x,join*.5,z,neck,h*.54,join,'#728695',6,0,yaw);
        b.cylinder(x,join+(h-join)*.5,z,0,neck,h-join,'#e1e9e6',6,0,yaw);
      }
    }
    if(d&&!alt)pine(b,s*6.25,.1,3,4+r()*2,spruce);
    b.box(s*4.55,.52,-4,.10,1.04,.10,'#cc784d');
    b.box(s*4.55,.90,-4,.16,.18,.15,'#e9e6cc');
    if(s<0){
      const x=alt?-8.2:-7.9;
      if(i%2===0){
        if(alt){b.box(x,-3.7,1,.47,7.4,.52,'#718894');b.box(x,-6.65,1,1.08,2.0,1.12,'#8499a0');}
        b.box(x,3.2,1,.25,6.4,.29,'#627584');b.box(x,6.28,1,1.8,.18,.35,'#7e8f96');
        for(const f of [-.65,.65])b.cylinder(x+f,6.38,1,.19,.19,.19,'#485b68',7,Math.PI/2);
      }
      beam(b,x+.55,6.53,-9,x+.55,6.53,9,.052,'#586d7b');
      if(i%4===1){b.box(x+.55,6.00,2,.06,1.04,.07,'#516977');b.box(x+.55,5.06,2,1.19,.86,1.43,'#c17450');b.box(x+.55,5.23,2,1.21,.37,1.45,'#607e91');b.box(x+.55,5.55,2,1.29,.12,1.50,'#e5ebe4');}
    }
  }
  for(let j=0;j<6;j++)b.box((r()-.5)*8,.018,j*3-7,.055,.013,.8+r()*1.7,alt?'#709caf':'#b1cbd4',0,r()-.45);
}
function desert(b,i,d,alt,r){
  for(const s of [-1,1]){
    if(alt){
      b.box(s*6.2,1.3,0,2.5,3.9,18,'#aa7955');
      for(const z of [-6,2])ruin(b,s*5.85,z,5.1);
      b.box(s*5.8,5.35,0,2.8,.52,18,'#d1af7e');
      if(i%3===1)b.box(0,5.9,-6,13,.69,1.6,'#c8a375');
      if(d)for(let j=0;j<6;j++)b.box(s*4.92,2.45,-7+2.6*j,.08,.72,.35,'#597b72',0,0,s*.13);
    }else{
      b.oval(s*(13+r()*2),-.25,0,21,4+r()*3,24,'#d2a571',0,r()*.7);
      if((i+(s>0?1:0))%2===0){
        const x=s*7.2;
        b.box(x,.28,1,1.8,.55,1.8,'#ad8057');b.cylinder(x,2.5,1,.41,.69,4.6,'#c69d6b',4,0,Math.PI/4);
        b.cylinder(x,5.12,1,0,.41,.72,'#e4c38d',4,0,Math.PI/4);
      }else{
        ruin(b,s*8,-3,2.5+r()*2);
        if(i%3===1){
          const x=s*6.3;b.cylinder(x,.63,1,.57,.59,2.4,'#ad825d',9,Math.PI/2,0,s*.16);
          for(const z of [.05,1.70])b.cylinder(x,.63,z,.61,.61,.15,'#6a8980',9,Math.PI/2);
        }
      }
      if((i+(s>0?3:0))%5===1){
        const x=s*6.45,z=3.67;
        b.cylinder(x,1.74,z,.17,.30,3.55,'#8b6647',8,0,0,s*.07);
        for(let n=0;n<7;n++){
          const a=n*.90+.23,dx=Math.cos(a),dz=Math.sin(a);
          const root=[x-s*.13,3.44,z],tip=[x+1.88*dx,3.17,z+1.88*dz];
          const mid=[x+dx,3.87,z+dz],l=[mid[0]-.29*dz,3.70,mid[2]+.29*dx],rt=[mid[0]+.29*dz,3.70,mid[2]-.29*dx];
          b.triangle(root,l,mid,'#657856');b.triangle(root,mid,rt,'#798557');
          b.triangle(mid,l,tip,'#536e52');b.triangle(mid,tip,rt,'#758154');
        }
      }
    }
    if(d && (i%2===0||alt)){
      const x=s*(alt?4.93:6.32),z=alt?-3.67:4.56;
      b.box(x,.79,z,.41,1.56,1.11,'#bea078',0,0,s*.08);
      for(let k=0;k<3;k++){
        b.box(x-s*.23,.45+k*.34,z,.075,.07,.56,'#697f73');
        b.box(x-s*.23,.54+k*.34,z+.18,.077,.18,.073,'#697f73',.34);
      }
    }
  }
  if(alt)for(let j=0;j<6;j++)for(const x of [-3,0,3])b.box(x,.006,-7.5+j*3,2.95,.022,2.94,j%3?'#c9a477':'#baa07a');
  else for(let j=0;j<11;j++)b.box((r()-.5)*8,.015,r()*17-8,.8+r(),.013,.086,'#c39964',0,-.36);
}
function harbor(b,i,d,alt,r){
  for(const s of [-1,1]){
    if(alt){
      b.box(s*9.4,-4.15,0,3,5.55,18,'#596d72');
      b.box(s*4.79,-.20,0,.98,.40,18,'#596d72');
      for(const z of [-6,3])b.cylinder(s*4.72,-3.05,z,.37,.48,6.2,'#4e646b',8);
      if((i+(s>0?1:0))%3===0){
        b.box(s*12,-.20,3,3.0,.42,3.1,'#738381');
        for(const dx of [-1,1])b.cylinder(s*12+dx,-3.03,3,.36,.47,6.05,'#536971',8);
      }
      if((i+(s>0?1:0))%3===1){
        b.oval(s*10.2,-3.30,0,5.1,4.1,15.9,'#733f38');
        b.box(s*10.2,-1.86,-.5,3.55,.34,9,'#b09c79');
        b.box(s*10.2,-1.21,-2.2,2.35,1.05,3.1,'#ddd0a9');
        b.box(s*10.2,-.52,-2.2,2.22,.37,2.88,'#3b666f');
        b.box(s*10.2,-.25,-2.2,2.49,.16,3.16,'#dfd1ac');
        b.cylinder(s*10.2,.46,-3.7,.09,.13,1.52,'#8a795f',6);
      }else if(d)for(const z of [-6,3])beam(b,s*4.72,-3.1,z,s*4.72,-.28,z+2.8,.18,'#8f7357');
    }else{
      b.box(s*10,-.5,0,11,.9,18,'#707d77');
      const colors=['#ac6449','#437c7e','#b8955c','#63798a'];
      for(let j=0;j<2;j++)container(b,s*(7.1+j*3),0,j*6-3,2.6,2.4,7.1,colors[(i+j+(s>0?2:0))%4]);
      if(i%2===0)container(b,s*7.1,2.42,-3,2.6,2.4,6.8,colors[(i+1)%4]);
      if(i%3===1){
        const x=s*14.3;b.box(x,2.16,-.9,5.5,4.32,11.8,'#6b7c7b');
        for(const side of [-1,1])b.box(x+side*1.44,4.67,-.9,3.07,.19,12.3,'#81908c',0,0,-side*.22);
        b.box(x,1.54,5.04,3.24,3.1,.12,'#4b646b');
        for(let j=0;j<4;j++)b.box(x,.55+j*.68,5.12,3.2,.08,.07,'#7f908c');
      }
    }
    if((i+(s>0?1:0))%3===0)crane(b,s*12,3,s);
    for(const z of [-6,3])b.cylinder(s*4.75,.22,z,.20,.27,.44,'#374b52',8);
    b.box(s*4.44,.018,0,.16,.025,18,'#d8af62');
    if(i%2===0){
      const x=s*5.12;
      b.cylinder(x,.33,-3,.25,.31,.66,'#454d4e',8);b.cylinder(x,.67,-3,.37,.35,.14,'#c19a63',8);
      for(let k=0;k<3;k++)b.cylinder(x,.19+.112*k,-3,.31,.34,.08,'#a89371',9);
      if(!alt&&d){
        b.box(s*5.72,.92,1,.15,1.84,.18,'#5b7379');
        b.box(s*5.72,1.66,1,.92,.55,.14,'#e2b560');
        for(const offset of [-.24,0,.24])b.box(s*5.72+offset,1.66,1.081,.07,.39,.052,'#545d5d',0,0,-.49);
      }
    }
  }
  for(const x of [-3.7,3.7])b.box(x,.015,0,.09,.021,18,alt?'#ad9066':'#414e56');
}
function neon(b,i,d,alt,r){
  for(const s of [-1,1]){
    // Joined podiums hide the horizon slit. Set back towers at street level
    // and keep the low service quarter below the elevated guideway.
    const deck=alt?-7.32:0,front=s*(alt?8.05:8.86),podiumWidth=alt?4.35:5.18;
    for(let n=0;n<3;n++){
      const z=-6+n*6,height=alt?4.02+((i+2*n)%4)*.44:2.9+((i+n)%3)*1.15;
      const cx=front+s*(n%2)*.25,face=cx-s*podiumWidth*.5;
      b.box(cx,deck+height/2,z,podiumWidth,height,6.04,n%2?'#514a62':'#43445b');
      b.box(cx,deck+height,z,podiumWidth+.17,.14,6.02,'#62617b');
      b.box(face-s*.04,deck+height*.65,z,.10,.27,4.73,n%2?'#538899':'#94749b');
      if(d){b.box(cx+s*.35,deck+height+.22,z+.97,1.06,.46,1.21,'#67667b');
        if(alt){b.box(cx,deck+height+.09,z-.92,2.16,.16,1.42,'#74889a');b.box(cx,deck+height+.18,z-.92,.073,.045,1.4,'#446477');}
        for(const dz of [-1.7,0,1.7])b.box(face-s*.07,deck+.8,z+dz,.08,.76,.91,'#73788d');}
    }
    b.box(s*18,deck+2.10,-.1,9.4,4.2,18.2,'#4d475e');
    if(alt){
      b.box(s*5.32,-6.84,0,2.91,1.01,18,'#555267');
      for(const z of [-6,0,6])b.box(s*5.36,-6.32,z,.07,.04,2.7,'#76abac');
      b.box(s*22,deck+3.25,4,5,6.5,6,'#51475c');
    }
    const x=s*(alt?10.4:7.2),h=6+r()*12,base=alt?-11:0,width=3+r()*2;
    const facade=x-s*(width*.5+.025);
    b.box(x,base+h*.5,0,width,h,7.1,'#39384f');
    b.box(x+s*4,base+h*.64,-5,3.9,h*1.28,5.1,'#49425e');
    for(let j=0;j<(d?6:3);j++){
      b.box(facade,base+1.25+j*h*.13,0,.10,.16,5.4,j%3?'#5ca8bc':'#cf77aa');
      if(d)for(let k=0;k<3;k++)b.box(x+(k-1)*width*.24,base+1.25+j*h*.13,3.58,width*.13,.29,.08,j%3?'#6590a9':'#bd81ab');
    }
    if(!alt){
      b.box(s*8.41,-.11,0,6.98,.27,18,'#424353');
      b.box(facade-s*.16,2.2,1.5,.35,1.83,2.2,'#35354d');
      for(let k=0;k<3;k++)b.box(facade-s*.36,1.85+.31*k,1.5+k*.12,.08,.10,1.29-k*.23,k%2?'#f0a0cf':'#65e9df');
      if(i%3===1){
        b.box(s*5.38,1.19,-3,.85,2.34,1.36,'#555470');
        b.box(s*5.38,1.54,-2.29,.68,.77,.09,'#65e9df');
        for(const k of [-.17,0,.17])b.box(s*5.38+k,1.58,-2.233,.055,.44,.036,'#51567c');
        b.box(s*5.38,2.36,-3,1.22,.15,1.68,'#826faa');
      }
    }
    b.box(s*4.42,.03,0,.09,.047,18,'#79dbd7');
    b.box(s*4.86,.27,0,.39,.55,18,'#4a4961');
    if(alt){
      beam(b,s*4.9,.1,-5,s*5.5,4.1,-5,.26,'#636582');
      beam(b,s*5.5,4.1,-5,s*2.9,6.4,-5,.25,'#6ad8d6');
      b.box(0,6.4,-5,5.8,.21,.31,'#a282bf');
      b.box(s*3.1,-3.83,1,.54,7.68,.61,'#514962');
      beam(b,s*4.1,-.25,-5,s*3.1,-7.42,1,.34,'#514962');
    }else if(d)b.box(s*5.82,3.5,-1,.24,1.55,2.5,'#a26ab9');
  }
  for(let j=0;j<4;j++)for(const x of [-1.12,1.12])b.box(x,.018,-7+4.5*j,.07,.018,alt?2.5:1.18,'#8cbcc7');
}
const builders={volcano,forest,summit,desert,harbor,neon};
function caldera(b,x,z){
  const count=30,rings=[[38,-4],[30,1],[23,7],[16,13],[10.1,20.2],[5.1,27],[3.3,23.8]];
  const slopes=['#654b51','#614752','#795356','#735054','#8e625c','#623e48'];
  const point=(k,j,lift=0)=>{
    const a=j*2*Math.PI/count,[radius,y]=rings[k];
    const relief=1+.10*Math.sin(5*a+.24*k)+.061*Math.cos(9*a-.22*k);
    const h=y+Math.sin(3*a+.4*k)*(k<2?.56:1.05)+.62*Math.sin(7*a+.3*k);
    return [x+Math.cos(a)*(radius*relief+lift)+k*.29,h,z+Math.sin(a)*(radius*relief+lift)];
  };
  for(let k=0;k<rings.length-1;k++)for(let j=0;j<count;j++){
    const a=point(k,j),c=point(k+1,j),d=point(k+1,j+1),e=point(k,j+1);
    const tone=slopes[k===5?5:(j*7+k)%5];
    b.triangle(a,c,e,tone);b.triangle(c,d,e,slopes[k===5?5:(j*7+k+(j%3===1?1:0))%5]);
  }
  b.cylinder(x+1.75,23.42,z,3.87,3.87,.15,'#ff9b45',13);
  // Rivers follow the relief of the near flank. They split below the rim.
  for(const [start,end,width] of [[7,0,.40],[9.2,2,.28],[6.6,1,.20]]){
    let j=start;
    for(let k=5;k>end;k--){
      const next=j+Math.sin(k*2+start)*.62,spread=width*(1.15-.09*k);
      const a=point(k,j-spread,.18),c=point(k,j+spread,.18);
      const d=point(k-1,next-spread,.23),e=point(k-1,next+spread,.23);
      b.triangle(d,a,e,'#ed8a50');b.triangle(a,c,e,'#ff9b45');j=next;
    }
  }
}
export function landscape(id,index,detail,district){
  const b=new Batch(true),r=rng(3947+index*129+id.charCodeAt(0));
  b.box(0,-.21,0,9.75,.40,18,worlds[id].road);
  if(!district)for(const s of [-1,1]){
    const width=id==='harbor'?15:55.1;
    b.box(s*(4.85+width/2),-4.96,0,width,9.66,18,worlds[id].edge);
  }
  builders[id](b,index,detail,district,r);
  return b.mesh().geometry;
}
// Positive local Z points out into the gorge. Extend the landward toe below
// the valley floor to close the sightline under the first outdoor chunk.
export function abutment(id){
  const b=new Batch(true),w=worlds[id];
  const stone=id==='summit'?'#7995a6':w.edge,cap=id==='summit'?'#bfdae0':w.road;
  b.box(0,-5.06,-.68,9.82,9.95,1.5,stone);
  for(const side of [-1,1]){
    for(let i=0;i<(id==='harbor'?2:8);i++){
      const near=4.84+i*7,far=near+7;
      const lip=x=>.35+.90*Math.sin(x*.34);
      const toe=x=>4.9+2.2*Math.sin(x*.34);
      const a=[side*near,-.16,lip(near)],c=[side*far,-.16,lip(far)];
      const d=[side*near,-9.98,toe(near)],e=[side*far,-9.98,toe(far)];
      const topA=[side*near,-.16,-2.6],topB=[side*far,-.16,-2.6];
      const tri=(p,q,r,t)=>side>0?b.triangle(p,q,r,t):b.triangle(p,r,q,t);
      tri(a,c,topA,cap);tri(c,topB,topA,cap);
      tri(a,d,c,stone);tri(c,d,e,stone);
      if(i===0){tri(a,topA,d,stone);tri(topA,[side*near,-10,-2.6],d,stone);}
    }
  }
  return b.mesh().geometry;
}
// The ground extends beyond the detailed street chunks so their last row
// meets the skyline even on the shortest draw-distance setting.
export function groundBlock(id,district){
  const b=new Batch(true),w=worlds[id];
  const y=district?(id==='forest'?-5.90:id==='neon'?-7.4:-7.55):-.24;
  const c=id==='summit'?(district?'#8eb3c3':'#bacfd5'):id==='forest'?'#536d48':w.edge;
  if(district)b.box(0,y-1.8,0,256,3.6,18,c);
  else for(const side of [-1,1]){
    const width=id==='harbor'?15:123;
    b.box(side*(4.88+width/2),y-4.8,0,width,9.6,18,c);
  }
  if(district&&id==='neon'){
    for(const side of [-1,1]){
      b.box(side*15,y+.032,0,4,.061,18,'#3f4057');
      b.box(side*15,y+.075,0,.083,.025,3,'#73989b');
      b.box(side*10.5,y+.12,0,4.75,.25,18,'#49475c');
    }
  }
  return b.mesh().geometry;
}
export function horizon(id){
  const b=new Batch(true),r=rng(501+id.charCodeAt(0));
  b.oval(0,-8,-116,242,14,30,worlds[id].edge);
  for(let j=-9;j<=9;j++){
    const x=j*11,z=-111-r()*13;
    if(id==='forest'){
      b.oval(x,-4.0,z+1,21,7.2,14,'#617c5b',0,r()*.42);
      pine(b,x,-2.2,z,13+r()*11,cypress);pine(b,x+4,-2.2,z+4,10+r()*8,cypress);
    }
    else if(id==='summit'){
      const h=(14+r()*18)*(1+.23*Math.sin(j*.9)),rot=r()*.85,snow=[],base=[],peak=[x+3.1*Math.sin(j),h-5,z+1];
      for(let k=0;k<7;k++){
        const a=k*2*Math.PI/7+rot,dx=Math.cos(a),dz=Math.sin(a),ratio=.29+r()*.19;
        const foot=[x+(15+3*r())*dx,-6,z+(11+2*r())*dz];base.push(foot);
        snow.push(peak.map((v,n)=>v+(foot[n]-v)*ratio));
      }
      for(let k=0;k<7;k++){
        const n=(k+1)%7;b.triangle(base[k],snow[k],base[n],k%2?'#7891a1':'#678396');
        b.triangle(snow[k],snow[n],base[n],k%2?'#77919e':'#8199a0');
        b.triangle(snow[k],peak,snow[n],k%2?'#d7e4e3':'#c4d6d8');
      }
    }else if(id==='volcano'){
      if(j===-2)caldera(b,x,z);
      else {const h=6+r()*8;b.cylinder(x,h*.5-5,z,1.5,12,h,'#69505c',7);}
    }else if(id==='desert'){
      b.oval(x,-4,z,25,11+r()*7,14,'#ba916c');
      if(j===-2||j===3)b.cylinder(x,3,z+4,0,14,18,'#c79c70',4,0,Math.PI/4);
    }else if(id==='harbor'){
      b.box(x,-1,z,11,6+r()*3,6,'#637d83');if(j%3===0)crane(b,x,z,1);
    }else{
      const h=9+r()*24;b.box(x,h*.5-8,z,6+r()*5,h,7,'#47435e');
      for(let k=0;k<3;k++)b.box(x,h*.25+k*2-4,z+3.54,4,.24,.08,'#8874a4');
    }
  }
  return b.mesh().geometry;
}
