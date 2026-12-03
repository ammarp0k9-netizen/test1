import {BufferGeometry,Float32BufferAttribute,Points,ShaderMaterial,Color} from './vendor/three.module.min.js';

// A single batch per frame for leaves, cinders, flurries, drifting sand,
// gulls or rain. The sky and collectible silhouettes stay readable.
const styles={volcano:[1,'#ffb36b'],forest:[2,'#b7b56d'],summit:[3,'#e5f6ff'],desert:[4,'#eec187'],harbor:[5,'#e7e8d3'],neon:[6,'#83c1d9']};
export function atmosphere(){
  const positions=[];let n=87;const rand=()=>((n=Math.imul(n,1664525)+1013904223)>>>0)/4294967296;
  for(let i=0;i<88;i++)positions.push(rand(),rand(),rand());
  const geometry=new BufferGeometry();geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('serial',new Float32BufferAttribute(Array.from({length:88},(_,i)=>i),1));
  const u={time:{value:0},scroll:{value:0},mode:{value:0},tint:{value:new Color()},pixels:{value:1}};
  const material=new ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,
    vertexShader:`uniform float time,scroll,mode,pixels;attribute float serial;varying float alpha,smoke;void main(){
      float seed=position.x*38.+position.z*7.;float bird=step(4.5,mode)*(1.-step(5.5,mode));
      float range=mix(65.,89.,bird);float z=-mod(position.z*range-scroll,range)+4.;
      float fall=mode<1.5?-.66:mode<2.5?.28:mode<3.5?.84:mode<5.5?.10:4.9;
      float y=.4+mod(position.y*8.-time*fall,8.)+bird*5.;
      float x=(position.x-.5)*26.+sin(time*(bird>.5?.47:.72)+seed)*1.3;
      if(mode<1.5)x=sign(x)*(abs(x)+4.);
      vec4 mv=modelViewMatrix*vec4(x,y,z,1.);gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(pixels*(mode==5.?320.:mode==6.?142.:96.)/max(2.,-mv.z),1.,mode==5.?18.:9.);
      alpha=smoothstep(2.,7.,-mv.z)*(1.-smoothstep(45.,87.,-mv.z));
      smoke=0.;
      if(mode==1. && serial<8.){
        float f=fract(time*.074+serial*.125);
        vec3 plume=vec3(-22.+f*7.+sin(3.*f),30.+f*10.,-116.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(plume,1.);
        gl_PointSize=pixels*(12.+32.*f);alpha=.42*sin(f*3.14159);smoke=1.;
      }
    }`,fragmentShader:`uniform float mode,time;uniform vec3 tint;varying float alpha,smoke;void main(){
      vec2 p=gl_PointCoord*2.-1.;float shape;
      if(mode==5.)shape=1.-smoothstep(.07,.27,abs(p.y-abs(p.x)*(.38+.25*sin(time*4.))));
      else if(mode==6.)shape=1.-smoothstep(.03,.27,abs(p.x-p.y*.27));
      else shape=1.-smoothstep(.30,.93,length(vec2(p.x,p.y*(mode==2.?1.9:1.))));
      if(smoke>.5)shape=1.-smoothstep(.12,1.,length(p));
      gl_FragColor=vec4(mix(tint,vec3(.26,.19,.22),smoke),alpha*shape*(mode==6.?.38:.76));
      #include <colorspace_fragment>
    }`});
  const mesh=new Points(geometry,material);mesh.frustumCulled=false;
  let current='';
  return {mesh,update(s,quality,ratio,reduced){
    const style=styles[s.mapId];mesh.visible=!!style&&!reduced;if(!mesh.visible)return;
    if(current!==s.mapId){current=s.mapId;u.mode.value=style[0];u.tint.value.set(style[1]);}
    geometry.setDrawRange(0,(style[0]===5?9:quality==='ultra'?88:quality==='stable'?50:24));
    u.scroll.value=s.distance;u.time.value=s.elapsed*.001;u.pixels.value=ratio;
  }};
}
