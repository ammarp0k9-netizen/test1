import * as T from './vendor/three.module.min.js';
import {surface,blobTexture} from './geometry.js';
import {BLOCK,cityBlock,skyline} from './city.js';
import {explorer} from './explorer.js';
import {propGeometry} from './props.js';
import {streetShade} from './sunlight.js';
import {LANE,ROWS,dimensions} from './course.js';

export const levels={
  turbo:{dpr:.84,pixels:480000,far:61,detail:false},
  stable:{dpr:1.08,pixels:850000,far:79,detail:true},
  ultra:{dpr:1.6,pixels:1850000,far:104,detail:true}
};
export function createView(canvas,palette,quality) {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:matchMedia('(pointer:fine)').matches,powerPreference:'high-performance'});
  renderer.setClearColor(0,0);
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(54,1,.13,155);
  scene.fog=new T.Fog(0xf1cdaa,25,104);
  scene.add(new T.HemisphereLight(0xe8f4ff,0xf1c9ad,1.91));
  const sun=new T.DirectionalLight(0xffedca,1.87);sun.position.set(-7,9,4);scene.add(sun);
  const distanceLayer=skyline();
  const distantColors=distanceLayer.geometry.attributes.color, tint=new T.Color(), haze=new T.Color(0xf1cdaa);
  for(let i=0;i<distantColors.count;i++){
    tint.fromBufferAttribute(distantColors,i).lerp(haze,.71);
    distantColors.setXYZ(i,tint.r,tint.g,tint.b);
  }
  distanceLayer.material=new T.MeshBasicMaterial({vertexColors:true,fog:false});scene.add(distanceLayer);
  const floor=new T.Mesh(new T.PlaneGeometry(220,160).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xe6bf9b}));
  floor.position.set(0,-.19,-73);scene.add(floor);
  const shade=streetShade();scene.add(shade.mesh);
  const hero=explorer(palette);scene.add(hero.root);
  const blobs=new T.MeshBasicMaterial({map:blobTexture(),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const shadowPlane=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const footShadow=new T.Mesh(shadowPlane,blobs);scene.add(footShadow);
  const shadowBatch=new T.InstancedMesh(shadowPlane,blobs,ROWS*3);
  shadowBatch.frustumCulled=false;scene.add(shadowBatch);
  const pools={};
  for(const kind of [...Object.keys(dimensions),'coin']){
    const mesh=new T.InstancedMesh(propGeometry(kind),surface,ROWS*3);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.frustumCulled=false;
    scene.add(mesh);pools[kind]=mesh;
  }
  const dummy=new T.Object3D();
  const blocks=[],templates=new Map();
  // Only visible blocks are constructed. Keep bounded templates for repeated streets.
  function template(id,detail){
    const key=id+'-'+detail;
    if(!templates.has(key))templates.set(key,cityBlock(id,detail).geometry);
    return templates.get(key);
  }
  function configureBlocks(){
    const count=Math.ceil(levels[quality].far/BLOCK)+2;
    while(blocks.length<count){const m=new T.Mesh(undefined,surface);m.userData.block=-1;scene.add(m);blocks.push(m);}
    for(let i=0;i<blocks.length;i++){blocks[i].visible=i<count;blocks[i].userData.block=-1;}
  }
  let w=1,h=1,camX=0,camY=0,scale=1,slow=0,healthy=0,ratio=1;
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
    scene.fog.near=levels[q].far*.40;scene.fog.far=levels[q].far+8;
    configureBlocks();resize();
  }
  function budget(dt){
    // Reduce fill rate after sustained missed frames. Avoid oscillating after one hitch.
    if(dt>.025){slow+=Math.min(dt,.12);healthy=0;}
    else {slow=Math.max(0,slow-dt*.5);healthy=dt<.019?healthy+dt:0;}
    if(slow>1.6 && scale>.68){scale=Math.max(.68,scale-.10);slow=0;resize();}
    if(healthy>10 && scale<1){scale=Math.min(1,scale+.05);healthy=0;resize();}
  }
  function place(mesh,x,y,z,angle=0,sx=1,sz=1){
    dummy.position.set(x,y,z);dummy.rotation.set(0,angle,0);dummy.scale.set(sx,1,sz);
    dummy.updateMatrix();mesh.setMatrixAt(mesh.count++,dummy.matrix);
  }
  const keys=Object.keys(pools);
  function render(s,dt,idle=false,snap=false){
    shade.scroll(s.distance);
    const cfg=levels[quality], first=Math.floor((s.distance+BLOCK/2)/BLOCK)-1;
    for(let i=0;i<blocks.length;i++){
      const m=blocks[i];if(!m.visible)continue;
      const n=first+i, id=((n%8)+8)%8;
      if(m.userData.block!==id){
        m.geometry=template(id,cfg.detail);m.userData.block=id;
      }
      m.position.z=s.distance-n*BLOCK;
    }
    hero.pose(s,dt,idle);
    footShadow.position.set(s.x+.08,.025,.06);
    const shadowSize=1-.19*Math.min(1.5,s.y);
    footShadow.scale.set(1.05*shadowSize,1,1.28*shadowSize);
    shadowBatch.count=0;
    for(const key of keys)pools[key].count=0;
    for(const row of s.rows){
      const z=s.distance-row.z;if(z< -cfg.far || z>8)continue;
      for(let i=0;i<3;i++){
        const kind=row.lanes[i];if(!kind)continue;
        place(pools[kind],(i-1)*LANE,0,z);
        const box=dimensions[kind];place(shadowBatch,(i-1)*LANE+.15,.023,z+.05,0,box.half*2.85,box.depth*2.7+.25);
      }
      for(let i=0;i<3;i++){
        if(row.collected&(1<<i))continue;
        place(pools.coin,row.coinLane*LANE,.79+.055*Math.sin(s.phase*.49+i),z+2.1+i*2.55,s.phase*.24+i*.49);
      }
    }
    for(const key of keys)pools[key].instanceMatrix.needsUpdate=true;
    shadowBatch.instanceMatrix.needsUpdate=true;
    const mobile=w<h, motion=reduced.matches ? .4 : 1;
    const track=s.x*(mobile ? .56 : .34), lift=s.y*.16*motion;
    const ease=snap?1:1-Math.exp(-dt*(mobile?8.6:6.6));
    camX+=(track-camX)*ease;camY+=(lift-camY)*ease;
    const back=mobile?Math.max(6.4,3.30/camera.aspect):5.15;
    camera.position.set(camX, (mobile?2.78:2.57)+camY,back);
    camera.lookAt(camX*(mobile ? .95 : .62),1.37+camY*.62,-8.4);
    distanceLayer.position.x=camX*.79;
    renderer.render(scene,camera);
  }
  setQuality(quality);
  return {render,resize,setQuality,budget,metrics:()=>({
    quality,ratio:Number(ratio.toFixed(2)),resolution:[canvas.width,canvas.height],
    calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
    geometries:renderer.info.memory.geometries
  })};
}
