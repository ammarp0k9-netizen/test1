import * as T from './vendor/three.module.min.js';
import {surface,blobTexture,pickupLightTexture,nightUniform} from './geometry.js';
import {BLOCK,cityBlock,skyline} from './city.js';
import {explorer} from './explorer.js';
import {propGeometry} from './props.js';
import {streetShade} from './sunlight.js';
import {LANE,UNIT,vehicleKind} from './motion.js';
import {trafficGeometry,paintMagnetIcon} from './traffic.js';
import {harbour} from './harbour.js';
import {worlds,mapAt,districtAt,hazardProgress} from './worlds.js';
import {landscape,horizon,abutment,groundBlock} from './landscapes.js';
import {worldVehicle,worldTunnel,worldHazard} from './world-props.js';
import {lavaField} from './lava.js';
import {atmosphere} from './atmosphere.js';
import {roadMaterial} from './road-surface.js';
import {fissures} from './fissure.js';

export const levels={
  turbo:{dpr:.84,pixels:480000,far:61,detail:0},
  stable:{dpr:1.08,pixels:850000,far:79,detail:1},
  ultra:{dpr:1.6,pixels:1850000,far:104,detail:2}
};
// Shadow tint, kicked-up material, print strength and particles per landing.
const footing={
  classic:['#735641','#bf9973',.80,.72],forest:['#344638','#957c4b',.92,.82],
  volcano:['#3a2936','#8d6760',.72,.84],summit:['#526e8b','#e0eff3',1.14,1.1],
  desert:['#846242','#e3bf84',1.10,1.2],harbor:['#3e5259','#91a29d',.52,.32],
  neon:['#433c60','#8a89aa',.38,.16]
};
export function createView(canvas,palette,quality) {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:matchMedia('(pointer:fine)').matches,powerPreference:'high-performance'});
  renderer.setClearColor(0,0);
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(54,1,.26,155);
  scene.fog=new T.Fog(0xf1cdaa,25,104);
  const hemi=new T.HemisphereLight(0xe8f4ff,0xf1c9ad,1.91);scene.add(hemi);
  const dayAmbient=new T.Color(0xe8f4ff), nightAmbient=new T.Color(0xb1c8ed), daySun=new T.Color(0xffedca),moon=new T.Color(0xaec8ff);
  const dayFog=new T.Color(0xf1cdaa),nightFog=new T.Color(0x435578);const duskFog=new T.Color(0xe6aa87),duskSun=new T.Color(0xffbd86);let lastNight=-1;
  const sun=new T.DirectionalLight(0xffedca,1.87);sun.position.set(-7,9,4);scene.add(sun);
  const distanceLayer=skyline();
  const openAir=new T.Color(),tunnelHaze=new T.Color();
  const distantColors=distanceLayer.geometry.attributes.color, tint=new T.Color(), haze=new T.Color(0xf1cdaa);
  for(let i=0;i<distantColors.count;i++){
    tint.fromBufferAttribute(distantColors,i).lerp(haze,.71);
    distantColors.setXYZ(i,tint.r,tint.g,tint.b);
  }
  distanceLayer.material=new T.MeshBasicMaterial({vertexColors:true,fog:false});scene.add(distanceLayer);
  const floor=new T.Mesh(new T.PlaneGeometry(220,160).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xe6bf9b}));
  floor.position.set(0,-7.79,-73);scene.add(floor);
  const distantRoad=new T.Mesh(new T.PlaneGeometry(9.9,104).rotateX(-Math.PI/2),new T.MeshLambertMaterial({color:0xc9a386}));
  distantRoad.position.set(0,-.06,-97);scene.add(distantRoad);
  const sea=harbour();scene.add(sea.mesh);
  let lava=null;
  const cracks=fissures();scene.add(cracks.group);
  const air=atmosphere();scene.add(air.mesh);
  const skylines=new Map([['classic',distanceLayer.geometry]]);
  let displayedMap='';
  const shade=streetShade();scene.add(shade.mesh);
  let hero=explorer(palette);scene.add(hero.root);
  const blobs=new T.MeshBasicMaterial({map:blobTexture(),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const shadowPlane=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const footShadow=new T.Mesh(shadowPlane,blobs);scene.add(footShadow);
  const shadowBatch=new T.InstancedMesh(shadowPlane,blobs,48);
  shadowBatch.frustumCulled=false;scene.add(shadowBatch);
  const pools={};
  const gold=new T.MeshPhongMaterial({vertexColors:true,emissive:0x482800,specular:0xffe59a,shininess:55});
  const treasure=new T.MeshPhongMaterial({vertexColors:true,emissive:0x24122c,specular:0xffdbfb,shininess:30});
  const enamel=new T.MeshPhongMaterial({vertexColors:true,emissive:0x370509,specular:0xffd7d9,shininess:42});
  const glowColors={chest:new T.Color(0xcf83ff),magnet:new T.Color(0xff2936)};
  const baseProps=['barrier','truck','awning','coin','cart'];
  for(const kind of [...baseProps,'sand','deck','bus','car','van','coach','wheel','chest','magnet','punishment','crossbar','portal','tunnel','dust','star']){
    const material=kind==='coin'?gold:kind==='chest'?treasure:kind==='magnet'?enamel:kind==='dust'?new T.MeshLambertMaterial():surface;
    const mesh=new T.InstancedMesh(baseProps.includes(kind)?propGeometry(kind):trafficGeometry(kind),material,kind==="wheel"?192:kind==="coin"?128:kind==='star'?144:64);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.frustumCulled=false;
    scene.add(mesh);pools[kind]=mesh;
  }
  paintMagnetIcon(document.getElementById('magnet-icon'),pools.magnet.geometry);
  const heldMagnet=new T.Mesh(pools.magnet.geometry,enamel);
  heldMagnet.scale.setScalar(.63);heldMagnet.rotation.set(.64,-.29,-.48);
  heldMagnet.position.set(.083,.12,.064);hero.grip.add(heldMagnet);
  let angle=null, characterId=palette.id;
  function setCharacter(character){
    if(character.id===characterId)return;
    characterId=character.id;
    const previous=hero;
    hero=explorer(character);hero.grip.add(heldMagnet);scene.add(hero.root);
    scene.remove(previous.root);
    previous.root.traverse(o=>{o.geometry?.dispose();o.material?.dispose();o.skeleton?.dispose();});

  }
  const glow=new T.InstancedMesh(shadowPlane,new T.MeshBasicMaterial({map:pickupLightTexture(),transparent:true,depthWrite:false,blending:T.AdditiveBlending}),8);
  glow.frustumCulled=false;scene.add(glow);pools.glow=glow;
  const signals=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:glow.material.map,color:0xffde8b,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),24);
  signals.frustumCulled=false;scene.add(signals);pools.signal=signals;
  const passedSigns=Array.from({length:3},()=>{
    const m=new T.Mesh(pools.awning.geometry,new T.MeshLambertMaterial({vertexColors:true,transparent:true,depthWrite:false}));
    m.visible=false;scene.add(m);return m;
  });
  const dummy=new T.Object3D();
  const blocks=[],templates=new Map(),roads=new Map();
  // Only visible blocks are constructed. Keep bounded templates for repeated streets.
  function template(id,detail,map,district){
    const key=id+'-'+detail+map+district;
    if(!templates.has(key))templates.set(key,map==='classic'?cityBlock(id,detail,district?'viaduct':'market').geometry:landscape(map,id,detail,district));
    return templates.get(key);
  }
  function configureBlocks(){
    const count=Math.ceil(levels[quality].far/BLOCK)+2;
    while(blocks.length<count){const m=new T.Mesh(undefined,surface);m.userData.block=-1;scene.add(m);blocks.push(m);}
    for(let i=0;i<blocks.length;i++){blocks[i].visible=i<count;blocks[i].userData.block=-1;}
  }
  let w=1,h=1,camX=0,camY=0,followX=0,followY=0,scale=1,slow=0,healthy=0,ratio=1,lensSpeed=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function resize() {
    w=Math.max(1,canvas.clientWidth);h=Math.max(1,canvas.clientHeight);
    const cfg=levels[quality];
    ratio=Math.min(devicePixelRatio||1,cfg.dpr,Math.sqrt(cfg.pixels/(w*h)))*scale;
    renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.fov=w<h?66:53;camera.updateProjectionMatrix();
  }
  function setQuality(q){
    quality=q;scale=1;slow=healthy=0;
    scene.fog.far=levels[q].far-3;scene.fog.near=scene.fog.far*.49;
    configureBlocks();resize();
  }
  function budget(dt){
    // Reduce fill rate after sustained missed frames. Avoid oscillating after one hitch.
    if(dt>.025){slow+=Math.min(dt,.12);healthy=0;}
    else {slow=Math.max(0,slow-dt*.5);healthy=dt<.019?healthy+dt:0;}
    if(slow>1.6 && scale>.68){scale=Math.max(.68,scale-.10);slow=0;resize();}
    if(healthy>10 && scale<1){scale=Math.min(1,scale+.05);healthy=0;resize();}
  }
  function place(mesh,x,y,z,angle=0,sx=1,sz=1,sy=1,rx=0,rz=0){
    dummy.position.set(x,y,z);dummy.rotation.set(rx,angle,rz);dummy.scale.set(sx,sy,sz);
    dummy.updateMatrix();mesh.setMatrixAt(mesh.count++,dummy.matrix);
  }
  const keys=Object.keys(pools);
  function themed(id,kind){
    if(id==='classic' && pools[kind])return pools[kind];
    const key=id+'/'+kind;
    if(!pools[key]){
      let geometry;
      if(kind==='land'||kind==='basin')geometry=groundBlock(id,kind==='basin');
      else if(kind==='abutment')geometry=abutment(id);
      else if(kind==='tunnel'||kind==='portal')geometry=worldTunnel(id,kind==='portal');
      else if(['signature','signatureBase','trolley','hoist','cart','awning','crossbar','barrier'].includes(kind))geometry=worldHazard(id,kind);
      else geometry=worldVehicle(id,kind);
      const mesh=new T.InstancedMesh(geometry,surface,64);mesh.count=0;mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);pools[key]=mesh;keys.push(key);
    }
    return pools[key];
  }
  const dust=Array.from({length:24},()=>({birth:-10000,life:1}));let dustCursor=0,lastStep=0,lastLand=0,lastGate=null;
  const prints=Array.from({length:6},()=>({birth:-10000}));let printCursor=0,renderedRound=null;
  const labelCanvas=document.createElement('canvas');labelCanvas.width=1536;labelCanvas.height=128;
  const labelTex=new T.CanvasTexture(labelCanvas);labelTex.colorSpace=T.SRGBColorSpace;
  const signs=new T.Mesh(new T.PlaneGeometry(6.72,.47),new T.MeshBasicMaterial({map:labelTex,transparent:true,depthWrite:false}));
  scene.add(signs);
  const gateVeil=new T.Mesh(new T.PlaneGeometry(9.45,5.68),new T.MeshBasicMaterial({color:0x030405,toneMapped:false,side:T.DoubleSide}));
  scene.add(gateVeil);
  function drawSigns(options){
    const c=labelCanvas.getContext('2d');c.clearRect(0,0,1536,128);c.textBaseline='middle';c.textAlign='center';c.direction='rtl';
    c.fillStyle='#fff2d4';
    options.forEach((word,lane)=>{
      const room=436,parts=String(word).trim().split(/\s+/);
      let lines=[];
      for(let size=66;size>=24;size-=3){
        c.font='bold '+size+'px Tahoma, sans-serif';lines=[''];
        for(const part of parts){
          const last=lines.length-1,next=[lines[last],part].filter(Boolean).join(' ');
          if(lines[last] && c.measureText(next).width>room)lines.push(part);
          else lines[last]=next;
        }
        if(lines.length<=2)break;
      }
      if(lines.length>2)lines=[lines[0],lines.slice(1).join(' ')];
      lines.forEach((line,i)=>c.fillText(line,256+lane*512,lines.length===1?64:35+i*57,room));
    });
    labelTex.needsUpdate=true;
  }
  function render(s,dt,idle=false,snap=false,frameFraction=1){
    if(renderedRound!==s){
      renderedRound=s;lastStep=s.steps;lastLand=s.landSerial;
      for(const p of prints)p.birth=-10000;
      for(const p of dust)p.birth=-10000;
    }
    const cfg=levels[quality], first=Math.floor((s.distance+BLOCK/2)/BLOCK)-1;
    const passage=s.gate||s.mapTunnel, night=1-s.daylight;
    nightUniform.value=night;
    const current=s.mapId,theme=worlds[current],changed=current!==displayedMap;
    const entry=passage?.destination?s.distance+passage.z+passage.length-56:s.mapEntry;
    const sector=(map,at)=>districtAt(at,passage?.destination && map===passage.mapId?passage.originEntry:entry);
    shade.mesh.visible=current==='classic' && !sector(current,s.distance);
    if(shade.mesh.visible)shade.scroll(s.distance);
    let seaStart=Infinity,seaEnd=-Infinity,lavaStart=Infinity,lavaEnd=-Infinity;
    for(let n=first;n*BLOCK-s.distance<165;n++){
      const at=n*BLOCK,ahead=at-s.distance,map=mapAt(s,ahead), district=sector(map,at);
      if(map==='harbor'||map==='classic'&&district){seaStart=Math.min(seaStart,ahead-9);seaEnd=ahead+9;}
      if(map==='volcano'&&district){lavaStart=Math.min(lavaStart,ahead-9);lavaEnd=ahead+9;}
    }
    sea.update(s,seaStart,seaEnd);
    if(lavaEnd>lavaStart&&!lava){lava=lavaField();scene.add(lava.mesh);}
    if(lava)lava.update(s,lavaStart,lavaEnd);
    air.update(s,quality,ratio,reduced.matches);
    cracks.begin(s.elapsed);
    distantRoad.position.z=-(first+Math.ceil(cfg.far/BLOCK)+1.5)*BLOCK+s.distance-52;
    for(let i=0;i<blocks.length;i++){
      const m=blocks[i];if(!m.visible)continue;
      const n=first+i, id=((n%8)+8)%8, ahead=n*BLOCK-s.distance;
      const map=mapAt(s,ahead),district=sector(map,n*BLOCK);
      const detail=cfg.detail===2&&ahead>48?1:cfg.detail,key=id+map+detail+district;
      if(m.userData.block!==key){
        m.geometry=template(id,detail,map,district);m.userData.block=key;
        const road=map+district;
        if(!roads.has(road))roads.set(road,roadMaterial(map,district,cracks.slots));
        m.material=roads.get(road);
      }
      m.position.z=-ahead;
    }
    if(templates.size>54){
      const active=new Set(blocks.map(b=>b.geometry));
      for(const [key,g] of templates){if(!active.has(g)){templates.delete(key);g.dispose();}if(templates.size<=40)break;}
    }
    if(changed){
      displayedMap=current;
      if(!skylines.has(current))skylines.set(current,horizon(current));
      distanceLayer.geometry=skylines.get(current);
      blobs.color.set(footing[current][0]);pools.dust.material.color.set(footing[current][1]);
      const el=canvas.parentElement;el.dataset.biome=current;
      el.style.setProperty('--world-sky',theme.sky);el.style.setProperty('--world-fog',theme.fog);
      dayFog.set(theme.fog);nightFog.set(theme.night);tunnelHaze.set(theme.edge);distantRoad.material.color.set(theme.road);
    }
    if(Math.abs(lastNight-night)>.005||snap||changed){
      lastNight=night;
      const dusk=4*night*(1-night);
      openAir.copy(dayFog).lerp(nightFog,night).lerp(duskFog,dusk*(current==='classic'||current==='desert'?.63:.15));
      canvas.parentElement.style.setProperty('--dusk',dusk.toFixed(3));
      floor.material.color.set(current==='classic'?'#dfbc9a':theme.edge).multiplyScalar(1-night*.63);
      hemi.color.copy(dayAmbient).lerp(nightAmbient,night);hemi.intensity=1.91-.31*night;
      sun.color.copy(daySun).lerp(moon,night).lerp(duskSun,dusk*.80);sun.intensity=1.87-.90*night;
      distanceLayer.material.color.setRGB(1-night*.78,1-night*.70,1-night*.54);
      canvas.parentElement.style.setProperty('--night',night.toFixed(3));
    }
    const tunnelDepth=passage?Math.min(-passage.z,passage.z+passage.length):0;
    scene.fog.color.copy(openAir).lerp(tunnelHaze,.76*Math.max(0,Math.min(1,tunnelDepth/13)));
    // Match the far silhouettes to the same haze without erasing the skyline.
    if(changed && current!=='classic'){
      const colors=distanceLayer.geometry.attributes.color;
      if(!distanceLayer.geometry.userData.hazed){
        for(let i=0;i<colors.count;i++){
          tint.fromBufferAttribute(colors,i).lerp(dayFog,.38);
          colors.setXYZ(i,tint.r,tint.g,tint.b);
        }
        colors.needsUpdate=true;distanceLayer.geometry.userData.hazed=true;
      }
    }
    const displayX=snap||s.impact||Math.abs(s.previousX-s.x)>.36?s.x:s.previousX+(s.x-s.previousX)*frameFraction;
    const portrait=idle&&angle!==null;
    hero.root.rotation.y=portrait?angle:0;
    hero.pose(s,dt,idle,displayX);
    heldMagnet.visible=s.elapsed<s.magnetUntil;
    footShadow.position.set(displayX+.05,s.ground+.029,.06);
    const shadowSize=1-.19*Math.min(1.5,Math.max(0,s.y-s.ground))+.08*s.landing;
    footShadow.scale.set(1.05*shadowSize,1,1.28*shadowSize);
    shadowBatch.count=0;
    if(!idle && s.steps!==lastStep && s.grounded && !s.support && !s.roll){
      const [left,right]=hero.contacts,foot=left.y<right.y?left:right;
      Object.assign(prints[printCursor++%prints.length],{birth:s.elapsed,d:s.distance,x:foot.x,z:foot.z});
    }
    for(const p of prints){
      const age=s.elapsed-p.birth;
      const life=250*footing[current][2];
      if(age>=0 && age<life){
        const size=(1-age/life)*footing[current][2];
        place(shadowBatch,p.x,.027,p.z+s.distance-p.d,0,.19*size,.35*size);
      }
    }
    if(s.grounded&&!s.roll)for(const p of hero.contacts){
      const separation=Math.max(0,p.y-s.ground), weight=Math.max(0,1-separation/.16);
      if(weight>0)place(shadowBatch,p.x,s.ground+.032,p.z,0,.22+.13*weight,.31+.16*weight);
    }
    for(const key of keys)pools[key].count=0;
    for(let n=first;n*BLOCK-s.distance<158;n++){
      const at=n*BLOCK,map=mapAt(s,at-s.distance);
      const district=sector(map,at);
      if(!district||!['volcano','classic','harbor'].includes(map))
        place(themed(map,district?'basin':'land'),0,0,s.distance-at);
      if(!district)continue;
      for(const side of [-1,1]){
        const next=at+side*BLOCK;
        if(!sector(map,next))place(themed(map,'abutment'),0,0,s.distance-at-side*BLOCK/2,side<0?Math.PI:0);
      }
    }
    for(const sign of passedSigns)sign.visible=false;
    if(passage){
      const skip=Math.max(0,Math.floor((-passage.z-10)/8));
      for(let i=skip;i<Math.ceil(passage.length/8);i++){
        const rel=passage.z+i*8;if(rel>132)break;
        place(themed(mapAt(s,rel),'tunnel'),0,0,-rel,0,1,Math.min(8,passage.length-i*8)/8);
      }
    }
    gateVeil.visible=!!s.gate&&!s.gate.resolved;
    const gateReveal=s.gate?Math.max(0,Math.min(1,(154-s.gate.z)/30)):1;
    const gateLift=(1-gateReveal*gateReveal*(3-2*gateReveal))*5.7;
    if(gateVeil.visible)gateVeil.position.set(0,2.82-gateLift,-s.gate.z-.29);
    signs.visible=!!s.gate && s.gate.z> -8;
    if(signs.visible){
      const gate=s.gate;if(lastGate!==gate.id || snap){drawSigns(gate.options);lastGate=gate.id;}
      signs.position.set(0,3.52-gateLift,-gate.z+.334);place(themed(gate.mapId,'portal'),0,-gateLift,-gate.z);
    }
    for(const e of s.entities){
      // Unselected gates have identical opaque interiors. Suppress even the
      // shadows and coins beyond them so oblique cameras cannot leak an answer.
      if(gateVeil.visible&&e.z>=s.gate.z-.05)continue;
      if(e.collected && e.kind==='coin'){
        const t=(s.elapsed-e.pickedAt)/245;
        if(t>=0 && t<1){
          const k=1-(1-t)*(1-t), x=e.pickX+(s.x-e.pickX)*k;
          const y=e.pickY+(s.y+1.06-e.pickY)*k+.14*Math.sin(t*Math.PI);
          const size=1.31*(1-k);
          place(pools.coin,x,y,.06+t*.22,s.phase*.17+t*1.25,size,size,size);
          const glint=Math.sin(Math.PI*t), spread=.11+t*.33;
          for(let i=0;i<3;i++){const a=i*2.094+e.id;place(pools.star,x+Math.cos(a)*spread,y+Math.sin(a)*spread,.24,0,glint,glint,1.45*glint);}
        }
        continue;
      }
      if(e.collected || e.kind==='gate' || e.z>132 || e.z+(e.length||0)<-9)continue;
      const x=(e.lane-1)*LANE,z=-e.z;
      if(e.kind==='coin'){
        const angle=s.elapsed*.0027+e.id*.17, height=(e.height??.44)*UNIT;
        const pull=e.pulling?Math.max(0,1-e.z/7)**1.6:0;
        const px=x+(s.x-x)*pull,py=height+(s.y+.92-height)*pull,pz=z*(1-pull);
        place(pools.coin,px,py,pz,angle,1.31,1.31,1.31);
        const flash=Math.max(0,Math.cos(angle*2))**14;
        if(flash>.15 && e.z<33)place(pools.star,px+.14,py+.17,pz+.08,0,.9*flash,.9*flash,1.13*flash);
        continue;
      }
      if(e.kind==='chest'||e.kind==='magnet'){
        const mag=e.kind==='magnet',t=s.elapsed*.003+e.id, bob=Math.sin(t);
        const size=1.75+bob*.12;
        glow.setColorAt(glow.count,glowColors[e.kind]);place(glow,x,.041,z,0,size,size);
        place(pools[e.kind],x,(mag?.96:.26)+bob*.09,z,mag?Math.sin(t*.49)*.65:.14*Math.sin(t*.47),mag?1.2:1.12,1.12,1.12);
        continue;
      }
      if(e.obstacleType==='train'){
        const closed=e.variant==='closed',van=closed&&!e.freight&&e.id%2===0;
        const map=e.mapId||current;
        if(map!=='classic')place(themed(map,e.coach?'coach':e.freight&&closed?'freight':e.variant),x,0,z);
        else if(e.coach)place(pools.coach,x,0,z);
        else if(closed && !van)place(pools.truck,x,0,z-e.length/2,0,1,e.length/4.24,1.13);
        else place(pools[van?'van':e.variant],x,0,z);
        if(map!=='neon'){
          const wheelScale=map==='summit'||map==='volcano'?.75:1;
          for(const side of [-1,1])for(const frac of (e.variant==='bus'||e.variant==='car'?[.45,.89]:[.24,.82]))
            place(pools.wheel,x+side*.86,.36,z-frac*e.length,0,wheelScale,wheelScale,wheelScale,(e.wheelTravel||0)/.34);
        }
        place(shadowBatch,x+.06,.024,z-e.length*.50,0,2.15,e.length+.2);
        const age=s.elapsed-e.warnedAt;
        if(age>=0 && age<720){
          const wave=reduced.matches?Math.sin(Math.PI*age/720):Math.sin(Math.PI*age/360)**2;
          const size=.13+.49*wave, closed=e.variant==='closed';
          const tip=closed?z+(e.coach?.112:e.id%2===0?-.025:.055):z-vehicleKind[e.variant].ramp+.09;
          for(const side of [-1,1])place(signals,x+side*.62,e.coach?.91:closed?1.03:.72,tip,0,size,1,size);
        }
      }else{
        const type=e.gateBarrier?'punishment':e.obstacleType==='wall'?'cart':e.obstacleType==='low'?'barrier':e.obstacleType==='overhead'?'crossbar':'awning';
        const map=e.mapId||current;
        if(e.signature){
          if(e.wide && e.lane!==1)continue;
          const span=e.wide && map!=='forest'?3.66:1;
          const speed=s.speed+(s.grounded?(s.support?.velocity||0):s.airCarry);
          const eta=e.cueSeconds??e.z/Math.max(1,speed);
          if(map==='volcano'){cracks.show(x,z,eta);continue;}
          // The motion settles before contact so the cue and hitbox agree.
          let placedX=x,placedZ=z,y=0,rx=0,sy=1,angle=0,rz=0;
          place(themed(map,'signatureBase'),map==='harbor'?0:x,0,z,0,map==='harbor'?1:span);
          const cleared=e.clearedAt!=null?Math.max(0,Math.min(1,(s.elapsed-e.clearedAt)/190)):0;
          if(map==='forest'){
            const tilt=hazardProgress(eta,2.36,.87);
            placedX=-4.47;y=1.16;rz=-Math.PI*.5*tilt;
          }else if(map==='summit'){
            const slide=1-hazardProgress(eta,1.99,.87);
            placedX=x+(Math.sign(x)||(e.id%2?1:-1))*2.72*slide;
            sy=1-cleared*.68;rx=cleared*.21;
          }
          else if(map==='desert')y=1.12*(1-hazardProgress(eta,1.90,.87));
          else if(map==='harbor'){
            const side=Math.sign(x)||(e.id%2?1:-1);
            const travel=hazardProgress(eta,2.65,.92);
            placedX=x+(side*4.18-x)*(1-travel);
            // Lower only after the load has reached its assigned lane.
            y=2.07*(1-hazardProgress(eta,1.43,.79));
            place(themed(map,'trolley'),placedX,0,z);
            place(themed(map,'hoist'),placedX,5.18,z,0,span,1,Math.max(.055,2.08-y));
          }
          else if(map==='neon'){
            sy=.08+.92*hazardProgress(eta,1.86,.82);
          }else{
            sy=.24+.76*hazardProgress(eta,1.98,.88);
            y=2.98*(1-sy);rx=.034*Math.sin(s.elapsed*.004+e.id);
          }
          if(e.z>0||type!=='awning')place(themed(map,'signature'),placedX,y,placedZ,angle,span,1,sy,rx,rz);
          else{
            const sign=passedSigns[e.lane],alpha=Math.max(0,1+e.z/3.4);
            if(alpha>0){sign.geometry=themed(map,'signature').geometry;sign.visible=true;sign.position.set(x,y,z);sign.scale.x=span;sign.material.opacity=alpha*alpha;}
          }
          place(shadowBatch,placedX+.05,.024,placedZ,0,2.12*span,1.09);
        }else if(type==='awning' && e.z<0){
          const sign=passedSigns[e.lane],alpha=Math.max(0,1+e.z/3.4);
          if(alpha>0){sign.geometry=themed(map,type).geometry;sign.visible=true;sign.position.set(x,0,z);sign.scale.x=1;sign.material.opacity=alpha*alpha;}
        }else place(e.gateBarrier?pools.punishment:themed(map,type),x,0,z,0,1,1,type==='cart'&&map==='classic'?1.57:1);
        if(!e.signature)place(shadowBatch,x+.05,.024,z,0,2.12,1.09);
      }
    }
    if(lastLand!==s.landSerial || lastStep!==s.steps){
      const land=lastLand!==s.landSerial;
      if(!idle&&(land||s.support?.variant==='sand')){
        const particles=land?Math.round((3+5*s.impactPower)*footing[current][3]):3;
        for(let i=0;i<particles;i++){
          const p=dust[dustCursor++%dust.length],a=(dustCursor*2.399);
          Object.assign(p,{birth:s.elapsed,x:s.x+Math.sin(a)*.17,y:s.ground+.055,d:s.distance,dx:Math.sin(a)*.72,life:land?395:280});
        }
      }
      lastLand=s.landSerial;lastStep=s.steps;
    }
    for(const p of dust){
      const age=s.elapsed-p.birth;if(age<0||age>p.life)continue;
      const k=age/p.life,r=(.075+.12*k)*(1-k);
      place(pools.dust,p.x+p.dx*k,p.y+.23*k,s.distance-p.d+.22,0,r*2.5,r*2.4,r*1.8);
    }
    if(s.elapsed<s.starsUntil){
      const fade=Math.min(1,(s.starsUntil-s.elapsed)/370);
      for(let j=0;j<4;j++){const a=(reduced.matches?0:s.elapsed*.0058)+j*Math.PI/2;place(pools.star,s.x+.35*Math.sin(a),s.y+1.79+.07*Math.cos(a),.22*Math.cos(a),a*.25,fade,fade,fade);}
    }
    for(const key of keys){
      const mesh=pools[key];mesh.visible=mesh.count>0;
      if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;}
    }
    shadowBatch.instanceMatrix.needsUpdate=true;
    if(glow.count)glow.instanceColor.needsUpdate=true;
    const mobile=w<h, motion=reduced.matches ? .4 : 1;
    const targetLens=(idle||reduced.matches)?0:Math.min(1,s.distance/1260);
    lensSpeed+=(targetLens-lensSpeed)*(snap?1:1-Math.exp(-dt*.95));
    const fov=(mobile?66:53)+lensSpeed*(mobile?1.6:2.2);
    if(Math.abs(camera.fov-fov)>.025){camera.fov=fov;camera.updateProjectionMatrix();}
    const base=s.grounded?s.ground:Math.min(s.y,s.roofOrigin);
    const track=displayX*(mobile ? .58 : .57), lift=base*.75+(s.y-base)*(mobile?.24:.33)*motion;
    const ease=snap?1:1-Math.exp(-dt*11);
    followX+=(track-followX)*ease;camX+=(followX-camX)*ease;
    followY+=(lift-followY)*ease;camY+=(followY-camY)*ease;
    const back=mobile?Math.max(6.85,3.48/camera.aspect):5.54;
    const landAge=(1-s.landing)/4.4;
    const landingStrength=s.hardLanding?.12:.057*s.impactPower;
    const kick=!reduced.matches && s.landing>0 && landAge<.19?-landingStrength*Math.sin(landAge*48)*Math.exp(-landAge*19):0;
    camera.position.set(camX, (mobile?3.57:3.22)+camY+kick,back);
    camera.lookAt(camX*(mobile ? .95 : .62),1.50+camY*.87+kick*.38,-8.4);
    if(portrait){
      const offset=0;
      camera.position.set(offset,1.24,mobile?2.54:2.70);
      camera.lookAt(offset,.78,0);
    }
    // Keep the horizon level during lane changes and landings.
    distanceLayer.position.x=camX*.79;
    renderer.render(scene,camera);
  }
  function dispose(){
    sea.dispose();lava?.dispose();
    const geometries=new Set([...templates.values(),...skylines.values()]),materials=new Set(roads.values()),textures=new Set();
    for(const road of roads.values())textures.add(road.userData.roadTile);
    scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)materials.add(o.material);o.skeleton?.dispose();});
    for(const m of materials){if(m.map)textures.add(m.map);m.dispose();}
    for(const g of geometries)g.dispose();for(const t of textures)t.dispose();renderer.dispose();renderer.forceContextLoss();
  }
  setQuality(quality);
  return {render,setPortrait(value){angle=value;},resize,setQuality,setCharacter,budget,dispose,metrics:()=>({
    quality,ratio:Number(ratio.toFixed(2)),resolution:[canvas.width,canvas.height],
    calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
    geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures
  })};
}
