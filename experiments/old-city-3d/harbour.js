import {CanvasTexture, Mesh, PlaneGeometry, RepeatWrapping, ShaderMaterial, Vector2} from './vendor/three.module.min.js';

// A tileable slope field. Mip filtering lets distant ripples flatten naturally.
function waveTexture(){
  const size=128,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(size,size),tau=2*Math.PI;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size*tau,v=y/size*tau;
    const long=Math.cos(2*u+4*v+.92*Math.sin(3*u-v));
    const crest=Math.cos(3*u-7*v+.75*Math.sin(2*u+v));
    const short=Math.sin(5*u+11*v+1.2*Math.sin(3*u-2*v));
    const i=(y*size+x)*4;
    pixels.data[i]=128+39*long+34*crest+26*short;
    pixels.data[i+1]=128+51*long-45*crest+23*short;
    pixels.data[i+2]=128+94*Math.sin(u+2*v+.8*Math.sin(2*u-v));
    pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  const texture=new CanvasTexture(canvas);texture.wrapS=texture.wrapT=RepeatWrapping;
  return texture;
}

export function harbour(){
  const map=waveTexture(),uniforms={
    waves:{value:map},scroll:{value:0},phase:{value:0},night:{value:0},lightDir:{value:new Vector2(-.30,-.95)}
  };
  const material=new ShaderMaterial({uniforms,
    vertexShader:`
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      uniform sampler2D waves;
      uniform float scroll,phase,night;
      uniform vec2 lightDir;
      varying vec3 world;
      void main(){
        vec2 p=vec2(world.x,world.z-scroll);
        vec3 a=texture2D(waves,p*vec2(.028,.043)+vec2(phase*.010,phase*.016)).rgb;
        vec3 b=texture2D(waves,p*vec2(.072,.088)+vec2(-phase*.015,phase*.009)).rgb;
        vec2 slope=(a.rg-.5)*.74+(b.gr-.5)*.32;
        vec3 n=normalize(vec3(slope.x,1.,slope.y));
        vec3 eye=normalize(cameraPosition-world);
        float grazing=pow(1.-clamp(dot(n,eye),0.,1.),2.);
        vec3 deep=mix(vec3(.019,.19,.225),vec3(.009,.039,.078),night);
        vec3 sky=mix(vec3(.32,.59,.63),vec3(.075,.13,.23),night);
        vec3 water=mix(deep,sky,.12+.8*grazing);
        water*=.83+.29*a.b;
        vec3 light=normalize(vec3(lightDir.x,.24,lightDir.y));
        float glints=pow(max(0.,dot(n,normalize(light+eye))),88.);
        water+=mix(vec3(1.,.75,.43),vec3(.36,.55,.74),night)*glints*.90;
        // The repeating span is nine metres; soft waterlines surround each pier.
        vec2 pier=vec2(abs(world.x)-4.82,mod(p.y+4.5,9.)-4.5);
        float ring=length(pier*vec2(1.,.77))+.15*(b.b-.5);
        float foam=(1.-smoothstep(.08,.32,abs(ring-(.63+.06*sin(phase*1.7)))))*(.30+.70*b.b);
        water=mix(water,mix(vec3(.66,.84,.79),vec3(.17,.29,.36),night),foam*.79);
        float haze=smoothstep(43.,142.,length(cameraPosition-world));
        water=mix(water,mix(vec3(.72,.66,.52),vec3(.090,.12,.19),night),haze*.75);
        gl_FragColor=vec4(water,1.);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new Mesh(new PlaneGeometry(1,1).rotateX(-Math.PI/2),material);
  return {mesh,update(s,near,far){
    mesh.visible=far>near;if(!mesh.visible)return;
    mesh.scale.set(360,1,far-near);mesh.position.set(0,-4.65,-(near+far)/2);
    uniforms.scroll.value=s.distance;uniforms.phase.value=s.elapsed*.001;uniforms.night.value=1-s.daylight;
  },dispose(){map.dispose();}};
}
