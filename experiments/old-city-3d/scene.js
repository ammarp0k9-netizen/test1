import * as T from './vendor/three.module.min.js';
import {surface,blobTexture,pickupLightTexture,nightUniform} from './geometry.js';
import {BLOCK,cityBlock,skyline} from './city.js';
import {explorer} from './explorer.js';
import {propGeometry} from './props.js';
import {streetShade} from './sunlight.js';
import {LANE,UNIT} from './motion.js';
import {trafficGeometry} from './traffic.js';
import {harbour} from './harbour.js';

export const levels={
  turbo:{dpr:.84,pixels:480000,far:61,detail:0},
  stable:{dpr:1.08,pixels:850000,far:79,detail:1},
  ultra:{dpr:1.6,pixels:1850000,far:104,detail:2}
};
export function createView(canvas,palette,quality) {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:matchMedia('(pointer:fine)').matches,powerPreference:'high-performance'});
  renderer.setClearColor(0,0);
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(54,1,.13,155);
  scene.fog=new T.Fog(0xf1cdaa,25,104);
  const hemi=new T.HemisphereLight(0xe8f4ff,0xf1c9ad,1.91);scene.add(hemi);
  const dayAmbient=new T.Color(0xe8f4ff), nightAmbient=new T.Color(0xb1c8ed), daySun=new T.Color(0xffedca),moon=new T.Color(0xaec8ff);
  const dayFog=new T.Color(0xf1cdaa),nightFog=new T.Color(0x435578);const duskFog=new T.Color(0xe6aa87),duskSun=new T.Color(0xffbd86);let lastNight=-1;
  const sun=new T.DirectionalLight(0xffedca,1.87);sun.position.set(-7,9,4);scene.add(sun);
  const distanceLayer=skyline();
  const distantColors=distanceLayer.geometry.attributes.color, tint=new T.Color(), haze=new T.Color(0xf1cdaa);
  for(let i=0;i<distantColors.count;i++){
    tint.fromBufferAttribute(distantColors,i).lerp(haze,.71);
    distantColors.setXYZ(i,tint.r,tint.g,tint.b);
  }
  distanceLayer.material=new T.MeshBasicMaterial({vertexColors:true,fog:false});scene.add(distanceLayer);
  const floor=new T.Mesh(new T.PlaneGeometry(220,160).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xe6bf9b}));
  floor.position.set(0,-7.79,-73);scene.add(floor);
  const sea=harbour();scene.add(sea.mesh);
  const shade=streetShade();scene.add(shade.mesh);
  const hero=explorer(palette);scene.add(hero.root);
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
  for(const kind of [...baseProps,'sand','deck','bus','car','van','wheel','chest','magnet','punishment','crossbar','portal','tunnel','dust','star']){
    const material=kind==='coin'?gold:kind==='chest'?treasure:kind==='magnet'?enamel:surface;
    const mesh=new T.InstancedMesh(baseProps.includes(kind)?propGeometry(kind):trafficGeometry(kind),material,kind==="wheel"?192:kind==="coin"?128:kind==='star'?144:64);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.frustumCulled=false;
    scene.add(mesh);pools[kind]=mesh;
  }
  const glow=new T.InstancedMesh(shadowPlane,new T.MeshBasicMaterial({map:pickupLightTexture(),transparent:true,depthWrite:false,blending:T.AdditiveBlending}),8);
  glow.frustumCulled=false;scene.add(glow);pools.glow=glow;
  const dummy=new T.Object3D();
  const blocks=[],templates=new Map();
  // Only visible blocks are constructed. Keep bounded templates for repeated streets.
  function template(id,detail,region){
    const key=id+'-'+detail+region;
    if(!templates.has(key))templates.set(key,cityBlock(id,detail,region).geometry);
    return templates.get(key);
  }
  function configureBlocks(){
    const count=Math.ceil(levels[quality].far/BLOCK)+2;
    while(blocks.length<count){const m=new T.Mesh(undefined,surface);m.userData.block=-1;scene.add(m);blocks.push(m);}
    for(let i=0;i<blocks.length;i++){blocks[i].visible=i<count;blocks[i].userData.block=-1;}
  }
  let w=1,h=1,camX=0,camY=0,followX=0,followY=0,scale=1,slow=0,healthy=0,ratio=1;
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
    scene.fog.near=48;scene.fog.far=106;
    configureBlocks();resize();
  }
  function budget(dt){
    // Reduce fill rate after sustained missed frames. Avoid oscillating after one hitch.
    if(dt>.025){slow+=Math.min(dt,.12);healthy=0;}
    else {slow=Math.max(0,slow-dt*.5);healthy=dt<.019?healthy+dt:0;}
    if(slow>1.6 && scale>.68){scale=Math.max(.68,scale-.10);slow=0;resize();}
    if(healthy>10 && scale<1){scale=Math.min(1,scale+.05);healthy=0;resize();}
  }
  function place(mesh,x,y,z,angle=0,sx=1,sz=1,sy=1,rx=0){
    dummy.position.set(x,y,z);dummy.rotation.set(rx,angle,0);dummy.scale.set(sx,sy,sz);
    dummy.updateMatrix();mesh.setMatrixAt(mesh.count++,dummy.matrix);
  }
  const keys=Object.keys(pools);
  const dust=Array.from({length:24},()=>({birth:-10000,life:1}));let dustCursor=0,lastStep=0,lastLand=0,lastGate=null;
  const prints=Array.from({length:6},()=>({birth:-10000}));let printCursor=0,renderedRound=null;
  const labelCanvas=document.createElement('canvas');labelCanvas.width=768;labelCanvas.height=80;
  const labelTex=new T.CanvasTexture(labelCanvas);labelTex.colorSpace=T.SRGBColorSpace;
  const signs=new T.Mesh(new T.PlaneGeometry(6.72,.47),new T.MeshBasicMaterial({map:labelTex,transparent:true,depthWrite:false}));
  scene.add(signs);
  const gateVeil=new T.Mesh(new T.PlaneGeometry(9.45,5.68),new T.MeshBasicMaterial({color:0x030405,fog:false,toneMapped:false,side:T.DoubleSide}));
  scene.add(gateVeil);
  function drawSigns(options){
    const c=labelCanvas.getContext('2d');c.clearRect(0,0,768,80);c.textBaseline='middle';c.textAlign='center';c.direction='rtl';
    c.font='bold 42px Tahoma, sans-serif';c.fillStyle='#fff2d4';
    options.forEach((word,i)=>c.fillText(word,128+256*i,39,224));labelTex.needsUpdate=true;
  }
  function render(s,dt,idle=false,snap=false){
    if(renderedRound!==s){
      renderedRound=s;lastStep=s.steps;lastLand=s.landSerial;
      for(const p of prints)p.birth=-10000;
      for(const p of dust)p.birth=-10000;
    }
    shade.mesh.visible=s.mapId!=='viaduct';
    if(shade.mesh.visible)shade.scroll(s.distance);
    const cfg=levels[quality], first=Math.floor((s.distance+BLOCK/2)/BLOCK)-1;
    const passage=s.gate||s.mapTunnel, night=1-s.daylight;
    nightUniform.value=night;
    let heldRegion=s.mapId;
    const transition=!!passage?.destination && passage.destination!==heldRegion;
    const boundary=transition?Math.max(-14,Math.min(157,passage.z+passage.length-40)):157;
    const near=heldRegion==='viaduct'?-14:boundary;
    const far=heldRegion==='viaduct'?boundary:transition && passage.destination==='viaduct'?157:near;
    sea.update(s,near,far);
    for(let i=0;i<blocks.length;i++){
      const m=blocks[i];if(!m.visible)continue;
      const n=first+i, id=((n%8)+8)%8, ahead=n*BLOCK-s.distance;
      const region=passage?.destination && ahead>passage.z+passage.length-40?passage.destination:heldRegion;
      const detail=cfg.detail===2&&ahead>48?1:cfg.detail,key=id+region+detail;
      if(m.userData.block!==key){m.geometry=template(id,detail,region);m.userData.block=key;}
      m.position.z=-ahead;
    }
    if(Math.abs(lastNight-night)>.005||snap){
      lastNight=night;
      const dusk=4*night*(1-night);
      scene.fog.color.copy(dayFog).lerp(nightFog,night).lerp(duskFog,dusk*.68);
      canvas.parentElement.style.setProperty('--dusk',dusk.toFixed(3));
      floor.material.color.setRGB(.72-night*.55,.56-night*.34,.39-night*.14);
      hemi.color.copy(dayAmbient).lerp(nightAmbient,night);hemi.intensity=1.91-.31*night;
      sun.color.copy(daySun).lerp(moon,night).lerp(duskSun,dusk*.80);sun.intensity=1.87-.90*night;
      distanceLayer.material.color.setRGB(1-night*.78,1-night*.70,1-night*.54);
      canvas.parentElement.style.setProperty('--night',night.toFixed(3));
    }
    hero.pose(s,dt,idle);
    footShadow.position.set(s.x+.05,s.ground+.029,.06);
    const shadowSize=1-.19*Math.min(1.5,Math.max(0,s.y-s.ground))+.08*s.landing;
    footShadow.scale.set(1.05*shadowSize,1,1.28*shadowSize);
    shadowBatch.count=0;
    if(!idle && s.steps!==lastStep && s.grounded && !s.support && !s.roll){
      const [left,right]=hero.contacts,foot=left.y<right.y?left:right;
      Object.assign(prints[printCursor++%prints.length],{birth:s.elapsed,d:s.distance,x:foot.x,z:foot.z});
    }
    for(const p of prints){
      const age=s.elapsed-p.birth;
      if(age>=0 && age<250){
        const size=1-age/250;
        place(shadowBatch,p.x,.027,p.z+s.distance-p.d,0,.19*size,.35*size);
      }
    }
    if(s.grounded&&!s.roll)for(const p of hero.contacts){
      const separation=Math.max(0,p.y-s.ground), weight=Math.max(0,1-separation/.16);
      if(weight>0)place(shadowBatch,p.x,s.ground+.032,p.z,0,.22+.13*weight,.31+.16*weight);
    }
    for(const key of keys)pools[key].count=0;
    if(passage){
      const skip=Math.max(0,Math.floor((-passage.z-10)/8));
      for(let i=skip;i<Math.ceil(passage.length/8);i++){
        const rel=passage.z+i*8;if(rel>104)break;
        place(pools.tunnel,0,0,-rel,0,1,Math.min(8,passage.length-i*8)/8);
      }
    }
    gateVeil.visible=!!s.gate&&!s.gate.resolved;
    const horizon=s.gate?Math.max(0,Math.min(1,(154-s.gate.z)/30)):1;
    const gateLift=(1-horizon*horizon*(3-2*horizon))*5.7;
    if(gateVeil.visible)gateVeil.position.set(0,2.82-gateLift,-s.gate.z-.29);
    signs.visible=!!s.gate && s.gate.z> -8;
    if(signs.visible){
      const gate=s.gate;if(lastGate!==gate.id || snap){drawSigns(gate.options);lastGate=gate.id;}
      signs.position.set(0,3.52-gateLift,-gate.z+.334);place(pools.portal,0,-gateLift,-gate.z);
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
      if(e.collected || e.kind==='gate' || e.z>102 || e.z+(e.length||0)<-9)continue;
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
        const closed=e.variant==='closed',van=closed&&e.id%2===0;
        if(closed && !van)place(pools.truck,x,0,z-e.length/2,0,1,e.length/4.24,1.13);
        else place(pools[van?'van':e.variant],x,0,z);
        {
          for(const side of [-1,1])for(const frac of (e.variant==='bus'||e.variant==='car'?[.45,.89]:[.24,.82]))
            place(pools.wheel,x+side*.86,.36,z-frac*e.length,0,1,1,1,(e.wheelTravel||0)/.34);
        }
        place(shadowBatch,x+.06,.024,z-e.length*.50,0,2.15,e.length+.2);
      }else{
        const type=e.gateBarrier?'punishment':e.obstacleType==='wall'?'cart':e.obstacleType==='low'?'barrier':e.obstacleType==='overhead'?'crossbar':'awning';
        place(pools[type],x,0,z,0,1,1,type==='cart'?1.57:1);place(shadowBatch,x+.05,.024,z,0,2.12,1.09);
      }
    }
    if(lastLand!==s.landSerial || lastStep!==s.steps){
      const land=lastLand!==s.landSerial;
      if(!idle&&(land||s.support?.variant==='sand')){
        const particles=land?Math.round(3+5*s.impactPower):3;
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
    const track=s.x*(mobile ? .58 : .57), lift=s.ground*.82+(s.y-s.ground)*(mobile?.24:.33)*motion;
    const ease=snap?1:1-Math.exp(-dt*11);
    followX+=(track-followX)*ease;camX+=(followX-camX)*ease;
    followY+=(lift-followY)*ease;camY+=(followY-camY)*ease;
    const back=mobile?Math.max(6.4,3.30/camera.aspect):5.15;
    camera.position.set(camX, (mobile?2.78:2.57)+camY,back);
    camera.lookAt(camX*(mobile ? .95 : .62),1.37+camY*.87,-8.4);
    // Keep the horizon level during lane changes and landings.
    distanceLayer.position.x=camX*.79;
    renderer.render(scene,camera);
  }
  function dispose(){
    sea.dispose();
    const geometries=new Set(templates.values()),materials=new Set(),textures=new Set();
    scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)materials.add(o.material);o.skeleton?.dispose();});
    for(const m of materials){if(m.map)textures.add(m.map);m.dispose();}
    for(const g of geometries)g.dispose();for(const t of textures)t.dispose();renderer.dispose();
  }
  setQuality(quality);
  return {render,resize,setQuality,budget,dispose,metrics:()=>({
    quality,ratio:Number(ratio.toFixed(2)),resolution:[canvas.width,canvas.height],
    calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
    geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures
  })};
}
