import {Vector3,Group,BufferGeometry,Float32BufferAttribute,ShaderMaterial,Mesh,DoubleSide,Points} from './vendor/three.module.min.js';
import {hazardProgress} from './worlds.js';

// The mesh lip and the cut through the basalt deck use the same transverse profile.
function edges(x){
  const centre=.25*Math.sin(5*x)+.15*Math.sin(13*x+.35);
  const half=(1.-Math.abs(x)**1.6)*(1.04+.16*Math.cos(6*x-.3));
  return [centre-half,centre+half];
}
const segments=20;
export function fissures(){
  const group=new Group(),slots=Array.from({length:3},()=>new Vector3(0,0,0));
  const positions=[],indices=[];
  for(let i=0;i<=segments;i++){
    const x=i*2/segments-1,[back,front]=edges(x);
    positions.push(x,.039,back,x,-.32,back+.026,x,-.32,front-.026,x,.039,front);
    if(i<segments)for(let j=0;j<3;j++){const k=4*i+j;indices.push(k,k+1,k+4,k+4,k+1,k+5);}
  }
  const geometry=new BufferGeometry();geometry.setAttribute('position',new Float32BufferAttribute(positions,3));geometry.setIndex(indices);
  const material=new ShaderMaterial({side:DoubleSide,uniforms:{time:{value:0}},
    vertexShader:`varying vec3 local;void main(){local=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float time;varying vec3 local;void main(){
      vec2 p=local.xz;float v=sin(p.x*8.+2.*sin(p.y*5.-time*.9))+sin(8.*p.y+3.*p.x-time*.69);
      vec3 lava=mix(vec3(.66,.051,.004),vec3(1.,.64,.055),smoothstep(-1.4,1.4,v));
      lava=mix(lava,vec3(.23,.026,.017),smoothstep(1.30,1.91,v));
      float depth=clamp((.039-local.y)/.359,0.,1.);
      vec3 rock=mix(vec3(.13,.057,.046),vec3(.56,.092,.014),depth*depth);
      vec3 color=mix(rock,lava,smoothstep(.89,.997,depth));
      color+=vec3(.85,.19,.015)*(1.-smoothstep(.0,.08,depth));
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`});
  const pieces=slots.map(()=>{const mesh=new Mesh(geometry,material);mesh.visible=false;group.add(mesh);return mesh;});
  const seeds=new BufferGeometry(),origins=[];
  for(let i=0;i<15;i++)origins.push(.86*Math.sin(i*7.13),i/15,Math.cos(i*2.4)*.34);
  seeds.setAttribute('position',new Float32BufferAttribute(origins,3));
  const sparks=slots.map(()=>{
    const m=new ShaderMaterial({transparent:true,depthWrite:false,uniforms:{intensity:{value:0},clock:material.uniforms.time},
      vertexShader:`uniform float clock,intensity;varying float fade;void main(){
        float life=fract(clock*(1.17+.28*position.y)+position.y);
        vec3 p=vec3(position.x*(.92+.13*life),.06+life*(.61+.74*position.y),position.z+.12*life);
        vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(59./max(2.,-mv.z),1.5,5.5);fade=sin(3.14159*life)*intensity;
      }`,fragmentShader:`varying float fade;void main(){
        float radial=1.-smoothstep(.13,.50,length(gl_PointCoord-.5));gl_FragColor=vec4(1.,.62,.14,radial*fade);
        #include <colorspace_fragment>
      }`});
    const mote=new Points(seeds,m);mote.frustumCulled=false;mote.visible=false;group.add(mote);return mote;
  });
  let count=0;
  return {group,slots,begin(elapsed){
    material.uniforms.time.value=elapsed*.001;count=0;
    for(let i=0;i<slots.length;i++){slots[i].z=0;pieces[i].visible=false;sparks[i].visible=false;}
  },show(x,z,eta){
    const warn=hazardProgress(eta,2.05,1.63),spread=hazardProgress(eta,1.56,.78);
    const width=.075*warn+.925*spread;
    if(width<.001||count===pieces.length)return;
    slots[count].set(x,z,width);
    const mote=sparks[count];mote.position.set(x,0,z);mote.scale.x=4.85;mote.visible=true;
    mote.material.uniforms.intensity.value=warn*(1-.57*spread);
    const piece=pieces[count++];piece.position.set(x,0,z);piece.scale.set(4.85,1,width);piece.visible=true;
  }};
}

// Clip all road layers, including the underside of the elevated causeway.
export function cutBasalt(shader,slots){
  shader.uniforms.fissureSlots={value:slots};
  shader.vertexShader='varying vec3 basaltWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',
    '#include <project_vertex>\n basaltWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader=`varying vec3 basaltWorld;uniform vec3 fissureSlots[3];
    vec2 lip(float x){
      float c=.25*sin(5.*x)+.15*sin(13.*x+.35);
      float h=(1.-pow(abs(x),1.6))*(1.04+.16*cos(6.*x-.3));return vec2(c-h,c+h);
    }\n`+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      float rimHeat=0.;
      for(int i=0;i<3;i++){
        vec3 slot=fissureSlots[i];vec2 p=basaltWorld.xz-slot.xy;
        p.x/=4.85;
        if(slot.z>0. && basaltWorld.y<.041 && abs(p.x)<1. && abs(p.y)<1.6){
          float column=(p.x+1.)*10.,left=floor(column)*.1-1.;
          vec2 edges=mix(lip(left),lip(left+.1),fract(column))*slot.z;
          if(p.y>edges.x && p.y<edges.y)discard;
          float d=min(abs(p.y-edges.x),abs(p.y-edges.y));
          rimHeat=max(rimHeat,(1.-smoothstep(.035,.21,d))*smoothstep(0.,.07,slot.z)*(1.-smoothstep(.91,1.,abs(p.x))));
        }
      }`).replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=rimHeat*vec3(1.3,.24,.018);');
}
