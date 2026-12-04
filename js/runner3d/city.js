import { Batch } from './geometry.js';

export const BLOCK = 18;
const HALF_PI = Math.PI/2;
const walls = ['#e2ad82','#cf9274','#ecc99c','#daa689','#d6876d','#e8bb8b'];
const awnings = ['#258780','#b95a45','#cd9a42','#3d7482'];
const pale = '#f4d2a1', teal = '#3d817f', basalt = '#374e54';
function noise(n) { const a = Math.sin(n*72.453+1.02)*2987.214; return a-Math.floor(a); }

function palm(b,x,z,h,turn) {
  b.cylinder(x,h*.5,z,.11,.21,h,'#9b7554',7,0,.2,-.035);
  for(let i=0;i<8;i++){
    const angle=i*Math.PI/4+turn, length=1.35+.35*noise(i+turn);
    const dx=Math.sin(angle), dz=Math.cos(angle), leaf=i%2?'#648875':'#4d8171';
    b.oval(x+dx*.67,h+.18,z+dz*.67,.53,.18,1.75,leaf,-.20,angle);
    b.oval(x+dx*1.36,h-.12,z+dz*1.36,.39,.14,length*.85,leaf,.57,angle);
  }
}
function tower(b,x,z,h) {
  b.cylinder(x,h*.5,z,.88,1.17,h,'#d9ad88',8,0,Math.PI/8);
  for(const [fraction,r] of [[.56,1.03],[.81,1.13],[.86,1.19],[.9,.87]])
    b.cylinder(x,h*fraction,z,r,r+.04,.16,pale,8);
  b.cylinder(x,h+.35,z,.66,.7,1.6,'#c18f73',8);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    b.box(x+.65*Math.sin(a),h+.4,z+.65*Math.cos(a),.25,.65,.07,basalt,0,a);
  }
  b.dome(x,h+1.14,z,.84,1.18,teal);
  b.cylinder(x,h+2.58,z,.02,.065,.67,'#b98b48',6);
}
function roofDome(b,x,y,z,r){
  b.cylinder(x,y+.3,z,r*.95,r,.6,'#c59a78',12);
  b.cylinder(x,y+.62,z,r*1.06,r*1.06,.12,pale,16);
  b.dome(x,y+.69,z,r,1.03*r,'#528e90');
  b.cylinder(x,y+1.0+1.03*r,z,.015,.07,.58,'#ac813e',6);
}
function shop(b,side,z,seed,extras) {
  const face=side*(5.65+noise(seed+21)*1.3), depth=2.8+noise(seed+1)*1.7;
  const w=5.8+noise(seed+2)*2.4, h=3.25+noise(seed+3)*2.8;
  const x=face+side*depth/2, plaster=walls[seed%walls.length];
  b.plaster(x,h/2,z,depth,h,w,plaster);
  b.box(x,.28,z,depth+.075,.55,w+.07,'#b99579');
  b.box(x,h-.12,z,depth+.28,.23,w+.27,pale);
  b.box(x,h+.12,z,depth+.13,.23,w+.16,plaster);
  const front=face-side*.04;
  // Exposed limestone at the corners. Each face is two baked triangles.
  const grain=['#cda582','#d7b08c','#c69d7d','#dfb994'];
  for(let row=0;row<2+extras;row++){
    const y=.67+row*.31;
    b.panel(face+side*(.33+.20*(row%2)),y,z+w/2+.011,.56+.29*(row%2),.27,grain[(row+seed+1)%4]);
    for(const end of [-1,1]){
      const width=.48+.34*noise(seed+row+end);
      b.panel(face-side*.009,y,z+end*(w/2-width/2-.06),width,.27,grain[(row+seed)%4],-side*HALF_PI);
    }
  }
  b.panel(x,h-.44,z+w/2+.013,depth,.10,'#bc916f');
  if(extras){
    const end=z+w/2+.014;
    b.panel(x,h-.98,end,.85,.63,'#8e715d');
    b.panel(x,h-.98,end+.006,.74,.51,'#4f7170');
    b.panel(x,h-.98,end+.012,.062,.51,pale);
    if(extras===2){
      for(const sign of [-1,1])b.panel(x+sign*.54,h-.98,end+.01,.21,.68,teal);
      for(const dy of [-.15,0,.15])b.panel(x,h-.98+dy,end+.018,.73,.035,'#b39d79');
      b.box(x,h-1.33,end+.08,1.29,.10,.21,pale);
    }
  }
  for(const ofs of [-w*.28,w*.28]){
    b.box(front,1.05,z+ofs,.08,1.83,1.45,'#786b62');
    b.box(front-side*.046,1.01,z+ofs,.085,1.75,1.15,seed%2?'#517877':'#696c62');
    b.arch(front-side*.07,1.92,z+ofs,.58,.78,.13,pale,HALF_PI);
    b.box(front-side*.1,.99,z+ofs-.69,.16,1.91,.16,pale);
    b.box(front-side*.1,.99,z+ofs+.69,.16,1.91,.16,pale);
    if(h>4.0) {
      b.box(front-side*.06,h-1.1,z+ofs,.13,1.03,.94,basalt);
      for(const sign of [-1,1]) b.box(front-side*.13,h-1.10,z+ofs+sign*.57,.09,1.12,.28,teal);
      b.box(front-side*.16,h-1.65,z+ofs,.3,.13,1.42,pale);
      if(extras){
        for(const dy of [-.27,0,.27]) b.box(front-side*.16,h-1.10+dy,z+ofs,.055,.041,1.12,'#a29a80');
        b.box(front-side*.16,h-1.10,z+ofs,.055,.91,.058,'#b39a75');
      }
    }
  }
  if(seed%3!==1) {
    const cloth=awnings[seed%awnings.length], span=3.85, out=1.12;
    for(let k=0;k<7;k++){
      const localZ=z-span/2+(k+.5)*span/7, stripe=k%2?'#f1d5a5':cloth;
      b.box(face-side*out/2,2.72,localZ,out+.06,.09,span/7+.012,stripe,0,0,side*.3);
      b.box(face-side*out,2.45,localZ,.07,.24,span/7+.012,stripe);
    }
    for(const dz of [-1.76,1.76]) b.box(face-side*1.02,1.2,z+dz,.08,2.4,.08,'#775840');
    b.box(face-side*.59,.54,z,1.02,.86,3.34,'#ac784d');
    b.box(face-side*.59,1.01,z,1.12,.13,3.47,'#e5ba79');
    if(extras) for(let i=0;i<6;i++) b.oval(face-side*.58,1.17,z-1.19+i*.46,.44,.34,.45,i%2?'#ce7743':'#a1a557');
  } else if(extras){
    b.cylinder(face-side*.53,.45,z+1,.31,.39,.83,'#ac6d51',9);
    b.cylinder(face-side*.53,.93,z+1,.28,.22,.15,pale,9);
  }
  if(seed%4===0) roofDome(b,x,h+.25,z,depth*.42);
  if(extras && seed%3===1){
    // Woven runner hung from a balcony, facing the street.
    const line=face-side*.18, mid=h-.48, rug=seed%2?'#a75449':'#357c7b';
    b.box(line,mid,z,.08,1.28,1.33,rug);
    for(const dy of [-.52,.52])b.box(line-side*.05,mid+dy,z,.035,.06,1.33,pale);
    b.box(line-side*.055,mid,z,.035,.45,.45,'#e6ba76',Math.PI/4);
    b.box(line-side*.08,mid,z,.032,.245,.245,rug,Math.PI/4);
    for(let f=-2;f<=2;f++)b.box(line,mid-.67,z+f*.22,.06,.09,.052,pale);
  }
  if(seed%3===2){
    const upperH=1.5+noise(seed)*1.1;
    b.box(x,h+upperH/2,z+.25,depth*.75,upperH,w*.6,plaster);
    b.box(x,h+upperH,z+.25,depth*.78,.16,w*.62,pale);
    for(const dx of [-.65,.65]) b.box(x+dx,h+upperH-.66,z+.25+w*.3+.025,.48,.67,.08,basalt);
  }
}
function gateway(b,z) {
  const r=4.98, outer=5.58, spring=3.18;
  b.arch(0,spring,z,r,outer,1.42,'#cf9772');
  b.arch(0,spring,z+.74,r-.01,r+.22,.14,pale);
  b.arch(0,spring,z-.74,r-.01,r+.22,.14,pale);
  for(const side of [-1,1]){
    const x=side*(r+.48);
    b.box(x,spring/2,z,1.15,spring,1.65,'#ca9777');
    b.box(x,3.13,z,1.42,.23,1.86,pale);
    b.box(x,.36,z,1.43,.72,1.91,'#b48a71');
    b.box(x,1.95,z+.84,.48,1.28,.08,'#447e7b');
    b.box(x,1.95,z+.90,.246,.246,.06,'#edc27c',0,0,Math.PI/4);
  }
  for(let i=1;i<12;i++){
    const a=i*Math.PI/12;
    b.box(Math.cos(a)*(r+.30),spring+Math.sin(a)*(r+.30),z+.79,.11,.46,.12,pale,0,0,a-HALF_PI);
  }
  b.box(0,spring+outer-.18,z+.81,.43,.7,.17,'#f2c288');
}
function flags(b,z,variant) {
  const y=5.08+.2*variant;
  for(let i=0;i<12;i++){
    const x=-6+i+.5, yy=y+.017*x*x;
    b.box(x,yy,z,1.03,.037,.037,'#756b57',0,0,x*.034);
    if(i%2===0)continue;
    // Four-sided tapered pennants hang below the line.
    b.part(flagForm(),x,yy-.27,z,.45,.53,.06,awnings[(i+variant)%4]);
  }
}
import { ConeGeometry } from './vendor/three.module.min.js';
let flag;
function flagForm(){return flag ||= new ConeGeometry(.5,1,3).rotateZ(Math.PI);}

export function cityBlock(index,extras,region="market") {
  const b=new Batch(!extras);
  b.box(0,-.18,0,10,.30,BLOCK,'#c9a386');
  // Large sandstone pavers in staggered courses, with hairline sand joints.
  for(let row=0;row<8;row++){
    const z=-9+(row+.5)*2.25, shift=row%2 ? 1.12 : 0;
    for(let col=-3;col<=2;col++){
      const l=Math.max(-4.9,col*2.24+shift), r=Math.min(4.9,(col+1)*2.24+shift);
      if(r-l<=.07)continue;
      const t=['#d9b597','#d9b498','#d7b397','#dfb99b','#dcb69a'][(row*7+col+index+5)%5];
      b.box((l+r)/2,.005,z,r-l-.028,.012,2.22,t);
    }
  }
  for(const side of [-1,1]){
    if(region!=='viaduct')b.box(side*6.55,.08,0,3.29,.25,BLOCK,'#c09a7d');
    if(region!=='viaduct')b.box(side*4.98,.12,0,.18,.24,BLOCK,'#f0cda4');
    for(let i=0;i<6;i++){
      b.box(side*1.12,.015,-8+i*3,.038,.015,.92,'#f1d6b4');
      b.box(side*4.67,.015,-8+i*3,.12,.017,1.5,'#bb8e71');
    }
    const seed=index*8+(side>0?4:0);
    if(region==='viaduct'){
      b.box(side*4.82,.15,0,.38,.30,BLOCK,'#c8a385');
      b.box(side*4.82,.76,0,.13,.10,BLOCK,'#506a67');
      b.box(side*4.82,.49,0,.07,.055,BLOCK,'#52645e');
      b.box(side*4.83,-.23,0,.50,.21,BLOCK,'#a47e66');
      for(const z of [-4.5,4.5])b.box(side*4.82,.52,z,.09,.46,.10,'#506a67');
      b.box(side*4.82,.46,0,.38,.92,.48,'#ae876b');
      b.box(side*4.82,.93,0,.47,.10,.58,pale);
      if(index%4===(side>0?2:0)){
        b.box(side*4.82,1.14,0,.22,.30,.22,'#ffcc73');
        b.box(side*4.82,1.32,0,.30,.07,.30,'#465955');
      }
      b.box(side*4.82,-3.8,0,.85,7.6,1.50,'#a78673');
      for(const z of [-4.5,4.5])b.arch(side*4.82,-4.72,z,4.09,4.52,.74,pale,Math.PI/2);
      b.box(side*4.82,-3.8,-8.68,.81,7.6,.64,'#a78673');
      b.box(side*4.82,-3.8,8.68,.81,7.6,.64,'#a78673');
      continue;
    }
    shop(b,side,-4.6,seed,extras);
    if((index+(side>0?1:0))%3===1){
      palm(b,side*6.5,4.1,4.8+noise(seed),seed);
      b.box(side*10,1.15,5,3.1,2.3,7,walls[(index+2)%6]);
    } else shop(b,side,4.2,seed+1,extras);
    if((seed+index)%3===0) tower(b,side*(10+noise(seed)*3),-3,8.3+noise(seed+5)*3.2);
    if(extras && index%2===0){
      const x=side*4.98,z=4.4;
      b.cylinder(x,1.43,z,.055,.095,2.86,'#3b5053',7);
      b.box(x,2.97,z,.32,.4,.32,'#ffcc73');
      b.cylinder(x,3.23,z,.06,.29,.2,'#3b5053',4,0,.78);
      b.cylinder(x,.14,z,.16,.2,.28,'#3b5053',8);
    }
  }
  if(region==="market" && index%4===2) gateway(b,6.5);
  if(region==="market" && index%3===0) flags(b,-4,index%4);
  return b.mesh();
}

export function skyline(){
  const b=new Batch();
  b.box(0,-4.4,-105,216,8.8,39,'#baa18d');
  // Layers of hills and a citadel set behind the vanishing point.
  for(let i=-8;i<=8;i++){
    const x=i*12;
    b.oval(x,1,-118,27,9+14*noise(i+30),12,'#b5a5a4');
    if(i%2===0)b.oval(x-4,0,-106,28,8+7*noise(i+33),10,'#c4a6a0');
  }
  for(let i=-9;i<=9;i++){
    const x=i*4.5, z=-88-noise(i+29)*7, h=3+noise(i+19)*4;
    b.box(x,h/2,z,4.9,h,5,'#bb9c88');
    if(i%3===0) roofDome(b,x,h,z,1.9);
    if(i%4===0) tower(b,x+1.8,z-1,8+noise(i+17)*4);
  }
  return b.mesh();
}
