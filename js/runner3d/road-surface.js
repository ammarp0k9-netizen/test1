import {CanvasTexture,RepeatWrapping,MeshLambertMaterial} from './vendor/three.module.min.js';
import {surface} from './geometry.js';
import {cutBasalt} from './fissure.js';

function surfaceTile(id,special){
  const size=256,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const c=canvas.getContext('2d'),pixels=c.createImageData(size,size);
  let seed=id.charCodeAt(0)*83+Number(special);
  const r=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const tau=Math.PI*2;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size*tau,v=y/size*tau;
    const mottled=6*Math.sin(u*2+Math.sin(v*3))+4*Math.cos(v*4+1.4*Math.sin(u));
    let shade=174+mottled+(r()-.5)*20;
    if(id==='desert')shade+=10*Math.sin(17*v+3*Math.sin(u+v)+Math.cos(2*u));
    if(id==='summit')shade+=8*Math.sin(v*7+3*Math.sin(u+v));
    if(id==='volcano')shade+=8*Math.sin(u*5+3*Math.sin(v))+6*Math.cos(v*8+Math.cos(u*3));
    if(id==='forest' && special)shade+=9*Math.sin(v*49+Math.sin(u*3)) + 5*Math.sin(v*88+Math.cos(u));
    if(id==='neon')shade+=13*Math.sin(v*5+Math.sin(2*u))*Math.cos(u)**6;
    const at=(y*size+x)*4;pixels.data[at]=pixels.data[at+1]=pixels.data[at+2]=shade;pixels.data[at+3]=255;
  }
  c.putImageData(pixels,0,0);
  function line(coords,width,color){
    c.beginPath();c.moveTo(coords[0][0],coords[0][1]);
    for(const p of coords.slice(1))c.lineTo(p[0],p[1]);
    c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  if(id==='classic'){
    for(let j=0;j<24;j++){
      const x=r()*size,y=r()*size;
      line([[x,y],[x+4,y+2],[x+8+r()*8,y+.8]],.86,'rgba(112,95,74,.50)');
    }
  }
  if(id==='volcano'||id==='summit'){
    for(let j=0;j<10;j++){
      let x=r()*size,y=r()*size;const points=[[x,y]];
      for(let k=0;k<5;k++){x+=5+r()*14;y+=r()*24-9;points.push([x,y]);}
      line(points,id==='volcano'?2.8:1.6,id==='volcano'?'rgba(43,29,38,.58)':'rgba(68,123,151,.62)');
      line(points.map(([a,b])=>[a,b-1.4]),1.1,id==='volcano'?'rgba(237,193,155,.36)':'rgba(249,255,255,.72)');
      if(j%2===0)line([points[2],[points[2][0]+3,points[2][1]-9],[points[2][0]+15,points[2][1]-16]],.9,'rgba(80,86,90,.43)');
    }
  }
  if(id==='volcano'){
    for(let j=0;j<28;j++){
      const x=r()*size,y=r()*size,rad=1+r()*4;
      c.fillStyle='rgba(65,50,60,.51)';c.beginPath();c.ellipse(x,y,rad,rad*.69,.32,0,tau);c.fill();
      line([[x-rad,y+.5],[x-rad*.4,y+rad*.68],[x+rad*.55,y+rad*.54]],.9,'rgba(211,173,141,.58)');
    }
  }
  if(id==='desert'&&!special||id==='summit'){
    for(let j=0;j<19;j++){
      const x=r()*size,y=r()*size,w=6+23*r();
      line([[x,y],[x+w*.34,y-1.7],[x+w*.67,y-2.0],[x+w,y-.7]],1.7,'rgba(242,232,203,.49)');
    }
  }
  if(id==='harbor'){
    for(let j=0;j<20;j++){
      const x=r()*size,y=r()*size,w=4+r()*15;
      line([[x,y],[x+w,y+r()*3]],1.1,'rgba(50,58,61,.46)');
    }
    c.fillStyle='#6b7371';c.fillRect(33,78,22,41);
    for(let y=81;y<118;y+=5)line([[35,y],[53,y]],2.1,'#a6aaa0');
  }
  if(id==='neon'){
    for(let j=0;j<4;j++){
      const x=8+j*64,y=24+32*(j%2);
      line([[x,y],[x+14,y],[x+18,y+5],[x+18,y+20]],1.2,'rgba(180,216,219,.8)');
      c.fillStyle='#c0cbd1';c.fillRect(x+15.5,y+19,5,2);
    }
  }
  if(id==='forest'&&!special){
    for(let j=0;j<33;j++){
      const x=r()*size,y=r()*size,rad=6+r()*21;const shade=c.createRadialGradient(x,y,0,x,y,rad);
      shade.addColorStop(0,'rgba(57,69,47,.27)');shade.addColorStop(1,'rgba(57,69,47,0)');
      c.fillStyle=shade;c.fillRect(x-rad,y-rad,2*rad,2*rad);
    }
    for(let j=0;j<34;j++){
      const x=r()*size,y=r()*size;c.fillStyle=j%3?'#aea482':'#827961';
      c.beginPath();c.ellipse(x,y,1+r()*2,1+r()*4,r()*3,0,tau);c.fill();
    }
  }
  if(id==='harbor'||id==='neon'||id==='desert'&&special){
    const grid=id==='harbor'?128:64;
    for(let y=0;y<size;y+=grid){
      line([[0,y+1],[256,y+1]],2,'rgba(53,58,64,.56)');
      for(let x=(y/grid%2)*grid/2;x<size;x+=grid){
        line([[x,y],[x,y+grid]],2,'rgba(60,62,65,.46)');
        if(id!=='desert'){c.fillStyle='#747a7e';c.fillRect(x+4,y+4,2.6,2.6);}
      }
    }
  }
  if(id==='volcano'||id==='desert'||id==='classic'||id==='forest'&&!special){
    for(let j=0;j<85;j++){
      const x=r()*size,y=r()*size,rad=.5+r()*2.7;
      c.fillStyle='rgba(79,75,66,.38)';c.beginPath();c.ellipse(x,y,rad,rad*.60,r()*2,0,tau);c.fill();
      c.fillStyle='rgba(224,211,180,.59)';c.fillRect(x-.4,y-rad*.42,rad*.9,.7);
    }
  }
  const tile=new CanvasTexture(canvas);tile.wrapS=tile.wrapT=RepeatWrapping;tile.anisotropy=2;
  return tile;
}
export function roadMaterial(id,district,fissureSlots){
  const tile=surfaceTile(id,district),material=new MeshLambertMaterial({vertexColors:true,flatShading:true});
  material.userData.roadTile=tile;
  material.customProgramCacheKey=()=>id==='volcano'?'basalt-cut':'biome-road-v1';
  material.onBeforeCompile=shader=>{
    surface.onBeforeCompile(shader);
    shader.uniforms.roadTile={value:tile};
    shader.vertexShader='varying vec2 roadUV; varying float grain;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      bool road=normal.y>.84 && abs(position.x)<4.96 && abs(position.y)<.044;
      vec2 vertical=abs(normal.x)>abs(normal.z)?position.zy:position.xy;
      roadUV=road?position.xz/vec2(7.,9.):(abs(normal.y)>.72?position.xz:vertical)/vec2(5.,5.);
      grain=road?1.:.38*(1.-min(1.,abs(glow)));
    `);
    shader.fragmentShader='uniform sampler2D roadTile;varying vec2 roadUV;varying float grain;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.rgb*=mix(vec3(1.),texture2D(roadTile,roadUV).rgb*1.46,grain);');
    if(id==='volcano')cutBasalt(shader,fissureSlots);
  };
  return material;
}
