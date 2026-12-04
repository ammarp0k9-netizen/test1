import {CanvasTexture, ClampToEdgeWrapping, RepeatWrapping, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace} from './vendor/three.module.min.js';
import {BLOCK} from './city.js';

// A single repeating coverage mask for street shadows. Project simple silhouettes
// at startup, including parts that cross a block boundary, then scroll its UVs.
export function streetShade() {
  const length=8*BLOCK, width=12, ppm=12;
  const canvas=document.createElement('canvas');canvas.width=144;canvas.height=length*ppm;
  const ctx=canvas.getContext('2d');
  ctx.scale(ppm,ppm);ctx.translate(width/2,0);ctx.fillStyle='#514658';
  const project=(x,y,z)=>[x+y*.79,z+y*.43];
  function poly(points){
    ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.closePath();ctx.fill();
  }
  function prism(x0,x1,z0,z1,h){
    const a=project(x0,h,z0),b=project(x1,h,z0),c=project(x1,h,z1),d=project(x0,h,z1);
    poly([a,b,c,d]);poly([[x1,z0],[x1,z1],c,b]);poly([[x0,z0],[x1,z0],b,a]);
  }
  const noise=n=>{const v=Math.sin(n*72.453+1.02)*2987.214;return v-Math.floor(v);};
  for(let n=-1;n<=8;n++){
    const id=(n+8)%8, center=n*BLOCK+BLOCK/2;
    for(const side of [-1,1]){
      const seed=id*8+(side>0?4:0);
      for(let k=0;k<2;k++){
        const s=seed+k, z=center+(k?-4.2:4.6);
        const face=side*(5.65+noise(s+21)*1.3);
        if(k && (id+(side>0?1:0))%3===1){
          const x=side*6.5, top=project(x,4.9,z);
          poly([[x-.12,z],[x+.12,z],[top[0]+.13,top[1]],[top[0]-.13,top[1]]]);
          for(let j=0;j<8;j++){
            const a=j*Math.PI/4+s;
            const dx=Math.cos(a), dz=Math.sin(a);
            poly([top,[top[0]+dx-.31*dz,top[1]+dz+.31*dx],[top[0]+dx*2.15,top[1]+dz*2.15],[top[0]+dx+.31*dz,top[1]+dz-.31*dx]]);
          }
        }else{
          const span=5.8+noise(s+2)*2.4, h=3.25+noise(s+3)*2.8;
          prism(Math.min(face,face+side*3),Math.max(face,face+side*3),z-span/2,z+span/2,h);
        }
      }
    }
    if(id%4===2){
      const z=center-6.5;
      for(let j=0;j<26;j++){
        const a=j*Math.PI/26,b=(j+1)*Math.PI/26;
        const p=(angle,r,d)=>project(r*Math.cos(angle),3.18+r*Math.sin(angle),z+d);
        poly([p(a,4.98,-.7),p(b,4.98,-.7),p(b,5.57,.7),p(a,5.57,.7)]);
      }
    }
  }
  const tex=new CanvasTexture(canvas);tex.colorSpace=SRGBColorSpace;
  tex.wrapS=ClampToEdgeWrapping;tex.wrapT=RepeatWrapping;tex.minFilter=LinearFilter;tex.generateMipmaps=false;
  const mesh=new Mesh(new PlaneGeometry(width,length).rotateX(-Math.PI/2),
    new MeshBasicMaterial({map:tex,transparent:true,opacity:.28,depthWrite:false}));
  // Plane UV v rises toward -Z, as does course distance. Image data starts at the top.
  mesh.position.set(0,.031,-length/2+BLOCK/2);
  mesh.renderOrder=1;
  return {mesh,scroll(distance){tex.repeat.y=-1;tex.offset.y=1-distance/length;}};
}
