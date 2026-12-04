import * as T from './vendor/three.module.min.js';
import {Batch} from './geometry.js';
import {costume} from './costumes.js';

// Bind-space pattern for the explorer. Shoulder openings join the sleeves vertex
// for vertex; the two trouser legs share their crotch seam. Rings at flexing
// joints blend the adjacent bones instead of exposing separate limb end caps.
export function makeExplorer(p){
  const bones=[],bind=[],number={},rig={};
  function bone(name,parent,x,y,z){
    const b=new T.Bone();b.name=name;const prev=parent?bind[number[parent]]:[0,0,0];
    b.position.set(x-prev[0],y-prev[1],z-prev[2]);if(parent)rig[parent].add(b);
    number[name]=bones.length;rig[name]=b;bones.push(b);bind.push([x,y,z]);return b;
  }
  bone('hips',null,0,.795,0);bone('spine','hips',0,.88,0);bone('chest','spine',0,1.135,-.007);
  bone('head','chest',0,1.424,-.025);
  for(const side of [-1,1]){
    const n=side<0?'L':'R';
    bone('arm'+n,'chest',side*.226,1.27,-.005);bone('elbow'+n,'arm'+n,side*.295,1.002,-.002);
    bone('hand'+n,'elbow'+n,side*.307,.766,-.026);
    bone('leg'+n,'hips',side*.121,.783,0);bone('knee'+n,'leg'+n,side*.127,.425,-.018);
    bone('foot'+n,'knee'+n,side*.126,.105,.012);
  }
  const pos=[],colors=[],idx=[],bi=[],bw=[],c=new T.Color(),circle=16,tau=2*Math.PI;
  const angles=Array.from({length:circle},(_,i)=>i*tau/circle);
  function point(x,y,z,col,w){
    const k=pos.length/3;pos.push(x,y,z);c.set(col);colors.push(c.r,c.g,c.b);
    const entries=typeof w==='string'?[[w,1]]:w;
    for(let i=0;i<4;i++){bi.push(i<entries.length?number[entries[i][0]]:0);bw.push(i<entries.length?entries[i][1]:0);}
    return k;
  }
  function ring(x,y,z,rx,rz,col,weights,as=angles,warp){
    return as.map((a,i)=>{const v=[x+rx*Math.cos(a),y,z+rz*Math.sin(a)];if(warp)warp(v,a,i);return point(...v,col,weights);});
  }
  function stitch(a,b,down=false,skip){
    for(let i=0;i<a.length;i++){
      if(skip?.has(i))continue;const j=(i+1)%a.length;
      if(down)idx.push(a[i],b[j],b[i],a[i],a[j],b[j]);else idx.push(a[i],b[i],b[j],a[i],b[j],a[j]);
    }
  }
  function rings(list,down=false){for(let i=1;i<list.length;i++)stitch(list[i-1],list[i],down);}
  const blend=(a,b,v)=>[[a,1-v],[b,v]];
  const original=!p.id||p.id==='explorer',ink=p.shade||'#203c4a',dark=p.hair||'#273d46',jacket=p.main||'#347e7f',light=original?'#449291':p.main,leather='#895638',welt=p.trim||'#bf9968',skin=p.skin;
  const holes=new Set([14,15,0,1,6,7,8,9]);
  const shirt=[
    ring(0,.765,.006,.228,.160,ink,'hips'),ring(0,.796,.006,.238,.164,ink,'hips'),
    ring(0,.854,0,.217,.144,jacket,blend('hips','spine',.48)),ring(0,.967,-.003,.206,.134,jacket,'spine'),
    ring(0,1.118,-.004,.236,.153,jacket,blend('spine','chest',.68)),
    ring(0,1.303,-.006,.247,.149,light,'chest'),ring(0,1.349,-.009,.176,.126,jacket,'chest'),ring(0,1.372,-.017,.088,.090,jacket,'chest')
  ];
  for(let i=1;i<shirt.length;i++)stitch(shirt[i-1],shirt[i],false,i===5?holes:null);
  const waist=ring(0,.858,.004,.207,.139,p.legs,'hips'),seam=new Map();
  for(const side of [-1,1]){
    const n=side<0?'L':'R',arm='arm'+n,el='elbow'+n,hand='hand'+n,leg='leg'+n,knee='knee'+n,foot='foot'+n;
    const indices=side>0?[14,15,0,1,2]:[6,7,8,9,10];
    const opening=[...indices.map(i=>shirt[4][i]),...indices.map(i=>shirt[5][i])].map(k=>({
      k,a:Math.atan2((pos[k*3+2]+.005)/.108,side*(pos[k*3+1]-1.2105)/.0925)
    })).sort((a,b)=>a.a-b.a);
    const as=opening.map(v=>v.a),sleeve=(x,y,z,rx,rz,col,w)=>ring(side*x,y,z,rx,rz,col,w,as);
    rings([opening.map(v=>v.k),sleeve(.254,1.225,0,.081,.103,jacket,blend('chest',arm,.72)),
      sleeve(.276,1.145,.002,.088,.100,light,arm),sleeve(.286,1.062,.001,.082,.09,jacket,arm),
      sleeve(.289,1.045,.001,.084,.091,'#a9b49b',blend(arm,el,.23)),sleeve(.290,1.025,0,.075,.08,'#e5bc7a',blend(arm,el,.34)),
      sleeve(.295,1.00,-.002,.061,.067,skin,blend(arm,el,.54)),sleeve(.300,.944,-.006,.067,.071,skin,el),
      sleeve(.305,.818,-.019,.049,.053,skin,el),sleeve(.307,.789,-.024,.053,.057,leather,blend(el,hand,.48)),
      sleeve(.308,.755,-.029,.05,.055,'#624c40',hand),sleeve(.311,.721,-.037,.058,.061,skin,hand),
      sleeve(.310,.690,-.045,.045,.060,skin,hand),sleeve(.308,.679,-.046,.035,.050,skin,hand)],true);
    const fingers=Array.from({length:8},(_,i)=>i*Math.PI/4);
    // Thumb, index, middle, ring and a shorter little finger.
    // All deform with the hand bone. Their tapered tips curl toward the palm.
    for(const [z,r,length] of [[-.089,.015,.051],[-.058,.016,.058],[-.029,.014,.052],[-.004,.012,.041]]){
      rings([ring(side*.310,.699,z,.032,r,skin,hand,fingers),
        ring(side*.305,.681,z,.030,r,skin,hand,fingers),
        ring(side*.296,.699-length,z-.005,.020,r*.88,skin,hand,fingers),
        ring(side*.282,.699-length,z-.006,.009,r*.58,skin,hand,fingers),
        ring(side*.278,.703-length,z-.006,.003,.003,skin,hand,fingers)],true);
    }
    rings([ring(side*.294,.743,-.068,.032,.028,skin,hand,fingers),
      ring(side*.278,.724,-.090,.029,.025,skin,hand,fingers),
      ring(side*.265,.701,-.097,.022,.019,skin,hand,fingers),
      ring(side*.263,.687,-.093,.014,.013,skin,hand,fingers),
      ring(side*.265,.680,-.090,.003,.004,skin,hand,fingers)],true);
    const layers=[
      ring(side*.126,.018,-.048,.090,.146,'#544137',foot),ring(side*.126,.044,-.054,.102,.162,welt,foot),
      ring(side*.126,.074,-.052,.100,.160,'#654639',foot),ring(side*.126,.103,-.043,.092,.146,leather,foot),
      ring(side*.126,.135,-.010,.083,.115,leather,blend(foot,knee,.28)),ring(side*.127,.192,.009,.082,.084,'#80593e',knee),
      ring(side*.127,.216,.010,.089,.091,welt,knee),ring(side*.127,.233,.012,.088,.090,'#725540',knee),
      ring(side*.127,.249,.012,.073,.078,ink,knee),ring(side*.127,.332,.001,.084,.090,p.legs,knee),
      ring(side*.127,.410,-.015,.077,.086,ink,blend(knee,leg,.32)),ring(side*.127,.451,-.014,.082,.090,p.legs,blend(knee,leg,.71)),
      ring(side*.124,.582,.003,.102,.111,p.legs,leg),ring(side*.120,.717,.002,.117,.127,'#2b4e5a',blend(leg,'hips',.25))
    ];rings(layers);
    const sole=point(side*.126,.018,-.048,'#544137',foot);
    for(let i=0;i<circle;i++)idx.push(sole,layers[0][i],layers[0][(i+1)%circle]);
    const top=angles.map((a,i)=>{
      if(side*Math.cos(a)>-.00001)return waist[i];
      const sz=Math.round(Math.sin(a)*1000);if(!seam.has(sz))seam.set(sz,point(0,.753+.103*Math.abs(Math.sin(a)),.004+.139*Math.sin(a),'#274651','hips'));return seam.get(sz);
    });stitch(layers.at(-1),top);
  }
  rings([ring(0,1.345,-.023,.074,.081,skin,'chest'),ring(0,1.429,-.024,.079,.082,skin,blend('chest','head',.77)),
    ring(0,1.466,-.017,.091,.088,skin,'head')]);
  const face=[[1.438,.065,.080,-.052],[1.467,.110,.118,-.052],[1.525,.148,.139,-.038],[1.547,.160,.145,-.035],[1.572,.167,.154,-.032],[1.596,.171,.153,-.029],
    [1.675,.173,.161,-.020],[1.755,.151,.150,-.014],[1.80,.110,.113,-.012],[1.826,.035,.039,-.012]];
  const headAngles=Array.from({length:36},(_,i)=>i*tau/36);
  const jaw={mechanic:.89,ranger:.92,courier:.91,alpinist:1.12,nomad:1.04}[p.id]||1;
  for(const layer of face)layer[1]*=1+(jaw-1)*Math.max(0,(1.63-layer[0])/.192);
  function noseDepth(y,sine){
    const front=Math.max(0,-sine);
    return Math.pow(front,21)*Math.exp(-Math.pow((y-1.574)/.046,2))*.033+
      Math.pow(front,9)*Math.exp(-Math.pow((y-1.550)/.018,2))*.011;
  }
  rings(face.map(([y,rx,rz,z])=>ring(0,y,z,rx,rz,skin,'head',headAngles,(v,a)=>{v[2]-=noseDepth(y,Math.sin(a));})));
  function faceZ(x,y){
    let i=1;while(i<face.length-1 && face[i][0]<y)i++;
    const low=face[i-1],high=face[i],t=Math.min(1,Math.max(0,(y-low[0])/(high[0]-low[0])));
    const mix=k=>low[k]+t*(high[k]-low[k]), along=-Math.sqrt(Math.max(.05,1-(x/mix(1))**2));
    return mix(3)+mix(2)*along-noseDepth(y,along);
  }
  function inset(contour,col,offset){
    const cx=contour.reduce((v,p)=>v+p[0],0)/contour.length,cy=contour.reduce((v,p)=>v+p[1],0)/contour.length;
    const center=point(cx,cy,faceZ(cx,cy)-offset-.002,col,'head');
    const rim=contour.map(([x,y])=>point(x,y,faceZ(x,y)-offset,col,'head'));
    for(let i=0;i<rim.length;i++)idx.push(center,rim[i],rim[(i+1)%rim.length]);
  }
  function ovalPatch(x,y,rx,ry,col,d){
    inset(Array.from({length:12},(_,i)=>[x+rx*Math.cos(i*tau/12),y+ry*Math.sin(i*tau/12)]),col,d);
  }
  for(const side of [-1,1]){
    const eye=(coords,col,offset)=>inset(coords.map(([x,y])=>[side*x,y]),col,offset);
    eye([[.028,1.612],[.045,1.631],[.072,1.637],[.099,1.631],[.113,1.619],[.096,1.606],[.070,1.600],[.045,1.602]],'#f5e3c9',.003);
    ovalPatch(side*.071,1.619,.0185,.0175,({ranger:'#544534',courier:'#705568',alpinist:'#52727e',mechanic:'#654536',nomad:'#625143'})[p.id]||'#896245',.007);
    ovalPatch(side*.070,1.620,.0105,.0123,'#293c3d',.010);
    ovalPatch(side*.066,1.627,.0054,.0049,'#fff1d5',.012);
    eye([[.027,1.614],[.043,1.633],[.074,1.641],[.100,1.635],[.117,1.621],[.099,1.631],[.073,1.635],[.047,1.628]],'#635044',.009);
    eye([[.029,1.650],[.047,1.664],[.084,1.668],[.111,1.660],[.119,1.654],[.088,1.657],[.052,1.655]],dark,.006);
    ovalPatch(side*.020,1.551,.007,.0036,'#ab795d',.003);
    if(original||p.id==='mechanic')for(const [x,y] of [[.101,1.575],[.115,1.580],[.108,1.568]])ovalPatch(side*x,y,.0032,.0026,'#b98a66',.003);
  }
  inset([[-.047,1.516],[-.031,1.512],[0,1.510],[.030,1.512],[.047,1.517],[.032,1.504],[.012,1.500],[-.016,1.501],[-.034,1.506]],'#875c52',.004);
  inset([[-.025,1.500],[.001,1.497],[.025,1.501],[.014,1.494],[-.010,1.493]],'#c48e76',.003);
  // A sculpted rear hairline leaves a visible neck above the scarf.
  const hairline=(v,a)=>{const back=(1+Math.sin(a))/2;v[1]-=.143*back+.011*Math.cos(a*5);};
  const headwear=['mechanic','alpinist','nomad'].includes(p.id);
  if(headwear)rings([ring(0,1.68,-.018,.177,.163,dark,'head',angles,hairline),ring(0,1.709,-.014,.176,.163,dark,'head')]);
  else if(p.id!=='diver')rings([ring(0,1.686,-.018,.178,.165,dark,'head',angles,hairline),ring(0,1.723,-.012,.181,.169,dark,'head'),
    ring(-.010,1.794,-.010,.148,.142,dark,'head'),ring(-.030,1.825,-.026,.080,.078,dark,'head'),ring(-.044,1.836,-.037,.005,.005,dark,'head')]);
  function detail(joint,build){
    const batch=new Batch();build(batch);const geom=batch.mesh().geometry;
    const a=geom.attributes.position, rgb=geom.attributes.color, start=pos.length/3;
    for(let i=0;i<a.count;i++){pos.push(a.getX(i),a.getY(i),a.getZ(i));colors.push(rgb.getX(i),rgb.getY(i),rgb.getZ(i));bi.push(number[joint],0,0,0);bw.push(1,0,0,0);}
    for(const i of geom.index.array)idx.push(start+i);geom.dispose();
  }
  if(original)detail('head',b=>{
    for(const side of [-1,1]){
      b.oval(side*.165,1.590,-.02,.064,.103,.064,skin);
      b.oval(side*.125,1.713,-.097,.104,.092,.14,dark,-.25,side*.31,-side*.23);
    }
    for(const side of [-1,1]){
      b.oval(side*.174,1.589,-.022,.025,.055,.038,'#c9956e');
    }
    b.oval(-.048,1.774,-.118,.228,.107,.17,'#314a51',-.27,0,-.24);
    // Swept locks break up the back silhouette in the chase camera.
    b.oval(-.064,1.728,.111,.167,.068,.094,'#314951',.16,.16,-.34);
    b.oval(.057,1.700,.126,.143,.051,.067,'#2a4248',.12,-.29,-.36);
    b.oval(-.125,1.704,.070,.080,.099,.064,'#324b4f',.18,.26,-.27);
  });
  // Soft, close-fitting pack. Its top is below the shoulder blades, with the
  // neck, scarf, and dark hair reading as three distinct silhouettes above it.
  const packRings=[[.815,.132,.038],[.851,.169,.063],[.939,.186,.083],[1.076,.174,.079],[1.140,.138,.058],[1.159,.081,.031]];
  if(original)rings(packRings.map(([y,rx,rz])=>ring(0,y,.153,rx,rz,'#30616a',blend('spine','chest',.43))));
  function ribbon(path,width,color,joint){
    const pairs=path.map(([x,y,z])=>[point(x-width/2,y,z,color,joint),point(x+width/2,y,z,color,joint)]);
    for(let i=1;i<pairs.length;i++){const [a,b]=pairs[i-1],[c,d]=pairs[i];idx.push(a,b,d,a,d,c);}
  }
  // Straps follow both surfaces and meet on the shoulders.
  if(original){
  for(const side of [-1,1]){
    ribbon([[side*.137,1.121,.184],[side*.153,1.229,.134],[side*.146,1.313,.096],[side*.123,1.35,.036],[side*.129,1.348,-.059],[side*.153,1.30,-.125],[side*.157,1.18,-.137],[side*.167,1.054,-.112],[side*.183,.988,-.072]],.034,'#816448','chest');
  }
  ribbon([[0,1.32,-.146],[0,1.16,-.163],[0,1.01,-.144],[0,.86,-.148]],.012,'#77a396','spine');
  detail('chest',b=>{
    b.oval(0,1.353,-.013,.34,.112,.284,'#e0ae63',-.07);
    b.oval(.097,1.276,-.129,.106,.159,.043,'#daa150',-.11,0,-.32);
    b.oval(.141,1.317,-.091,.075,.078,.059,'#cc9148');
    b.oval(-.098,1.328,.087,.12,.069,.073,'#d69a50',-.29,0,.31);
    b.oval(-.129,1.262,.109,.074,.146,.041,'#e7b665',-.23,0,-.36);
    for(const side of [-1,1]){


      b.box(side*.155,1.19,-.141,.044,.025,.012,welt);
      b.box(side*.155,1.188,.14,.044,.025,.012,welt);
    }
  });
  detail('spine',b=>{
    b.box(0,1.087,.224,.277,.105,.032,'#528581',-.115);
    b.box(0,1.036,.239,.262,.012,.014,'#92a58b');
    b.box(0,1.008,.245,.043,.097,.021,'#a57f51');
    b.box(0,1.027,.26,.045,.045,.018,'#ecc37e',0,0,Math.PI/4);
    b.box(0,.902,.226,.239,.076,.036,'#426f70');
    b.cylinder(-.174,.969,.159,.038,.039,.18,'#c4ab79',8,0,0,-.10);
    b.box(.115,1.096,-.140,.097,.058,.017,'#518b84',0,-.34,-.06);
  });
  }else costume(p,detail);
  const g=new T.BufferGeometry();
  for(const [key,attr] of Object.entries({position:new T.Float32BufferAttribute(pos,3),color:new T.Float32BufferAttribute(colors,3),skinIndex:new T.Uint16BufferAttribute(bi,4),skinWeight:new T.Float32BufferAttribute(bw,4)}))g.setAttribute(key,attr);
  g.setIndex(idx);g.computeVertexNormals();
  const mesh=new T.SkinnedMesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  mesh.add(rig.hips);mesh.updateMatrixWorld(true);mesh.bind(new T.Skeleton(bones));mesh.frustumCulled=false;
  // Select the outline of each weighted body part in the plane of the tumble.
  // Ground contact then needs only these silhouette vertices on rolling frames.
  const probes=new Set();
  for(let bone=0;bone<bones.length;bone++){
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,dy=Math.cos(a),dz=Math.sin(a);let best=-Infinity,selected=-1;
      for(let n=0;n<pos.length/3;n++){
        if(bi[n*4]!==bone)continue;
        const score=pos[n*3+1]*dy+pos[n*3+2]*dz;
        if(score>best){best=score;selected=n;}
      }
      if(selected>=0)probes.add(selected);
    }
  }
  return {mesh,rig,probes:[...probes]};
}
