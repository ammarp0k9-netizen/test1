import {CanvasTexture,Mesh,PlaneGeometry,RepeatWrapping,ShaderMaterial} from './vendor/three.module.min.js';

// Bake the boundaries of irregular crust plates. Only two filtered texture
// reads are needed per fragment to advect the crust and expose hotter seams.
export function lavaField(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(128,128);
  let seed=74;const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const sites=Array.from({length:36},()=>[.12+.76*random(),.12+.76*random(),random()]);
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    const u=x*6/128+.06*Math.sin(y*Math.PI/16),v=y*6/128+.08*Math.cos(x*Math.PI/32);
    let a=99,b=99,tone=0;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const X=Math.floor(u)+i,Y=Math.floor(v)+j,p=sites[((Y%6+6)%6)*6+(X%6+6)%6];
      const d=Math.hypot(X+p[0]-u,Y+p[1]-v);
      if(d<a){b=a;a=d;tone=p[2];}else if(d<b)b=d;
    }
    const at=(y*128+x)*4;pixels.data[at]=Math.min(255,(b-a)*465);
    pixels.data[at+1]=tone*255;pixels.data[at+2]=Math.min(255,a*255);pixels.data[at+3]=255;
  }
  ctx.putImageData(pixels,0,0);const crust=new CanvasTexture(canvas);crust.wrapS=crust.wrapT=RepeatWrapping;
  const uniforms={crust:{value:crust},clock:{value:0},scroll:{value:0}};
  const material=new ShaderMaterial({uniforms,vertexShader:`
    varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader:`
    varying vec3 w;uniform sampler2D crust;uniform float clock,scroll;
    void main(){
      vec2 p=vec2(w.x,w.z-scroll);float t=clock;
      vec2 uv=p*vec2(.027,.021);uv.y+=t*.012;
      uv.x+=.063*sin(uv.y*7.+t*.31)+.030*sin(uv.y*17.-t*.17);
      vec3 cell=texture2D(crust,uv).rgb;
      float eddy=texture2D(crust,uv*1.7+vec2(.31,-t*.009)).b;
      float heat=1.-smoothstep(.045,.39,cell.r+eddy*.11);
      float core=1.-smoothstep(.014,.128,cell.r);
      float pulse=.76+.24*sin(eddy*9.+t*1.4+cell.g*4.);
      vec3 rock=mix(vec3(.050,.019,.023),vec3(.21,.046,.023),cell.g*.62+eddy*.25);
      vec3 rgb=mix(rock,vec3(1.,.16,.015)*pulse,heat);
      rgb=mix(rgb,vec3(1.,.61,.095),core*(.78+.22*pulse));
      rgb=mix(rgb,vec3(.42,.22,.20),smoothstep(56.,156.,length(w-cameraPosition))*.66);
      gl_FragColor=vec4(rgb,1.);
      #include <colorspace_fragment>
    }`});
  const mesh=new Mesh(new PlaneGeometry(1,1).rotateX(-Math.PI/2),material);
  return {mesh,update(s,near,far){mesh.visible=far>near;if(!mesh.visible)return;
    mesh.scale.set(230,1,far-near);mesh.position.set(0,-2.4,-(near+far)/2);
    uniforms.clock.value=s.elapsed*.001;uniforms.scroll.value=s.distance;
  },dispose(){crust.dispose();}};
}
