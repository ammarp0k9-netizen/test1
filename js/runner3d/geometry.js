import * as T from './vendor/three.module.min.js';

// Bake many colored parts into one indexed mesh. Templates are shared at build time.
const forms = new Map();
function form(key, factory) {
  if (!forms.has(key)) forms.set(key, factory());
  return forms.get(key);
}
const box = form('box', () => new T.BoxGeometry());
const panel = form('panel', () => new T.PlaneGeometry());
const matrix = new T.Matrix4(), normalMatrix = new T.Matrix3(), pos = new T.Vector3();
const norm = new T.Vector3(), color = new T.Color(), rotation = new T.Quaternion();
const translation = new T.Vector3(), size = new T.Vector3(), euler = new T.Euler();
export const surface = new T.MeshLambertMaterial({vertexColors: true, flatShading: true});

export const nightUniform={value:0};
surface.onBeforeCompile=shader=>{
  shader.uniforms.cityNight=nightUniform;
  shader.vertexShader='attribute float glow; varying float cityGlow;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n cityGlow=glow;');
  shader.fragmentShader='uniform float cityNight; varying float cityGlow;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(1.0,.54,.19)*max(0.,cityGlow)*cityNight+diffuseColor.rgb*max(0.,-cityGlow)*(.38+.72*cityNight);');
};
const luminous=new Set(['#ffcc73','#ffbe70','#ffe3a7','#ef8662','#ffe2a0','#374e54','#ffd87a','#ff9b45']);
const enamelLights=new Set(['#65e9df','#65ddd7','#64e3db','#5ca8bc','#cf77aa','#f0a0cf','#6ad8d6','#e2fcf3']);
export class Batch {
  constructor(lowDetail = false) {
    this.lowDetail=lowDetail;
    this.glows=[]; this.positions = []; this.normals = []; this.colors = []; this.indices = [];
  }
  part(shape, x, y, z, w, h, d, tint, rx = 0, ry = 0, rz = 0) {
    translation.set(x,y,z); size.set(w,h,d);
    rotation.setFromEuler(euler.set(rx,ry,rz));
    matrix.compose(translation, rotation, size); normalMatrix.getNormalMatrix(matrix);
    const start = this.positions.length / 3;
    const {position, normal} = shape.attributes;
    color.set(tint);const glow=luminous.has(tint)?1:enamelLights.has(tint)?-1:0;
    for (let i = 0; i < position.count; i++) {
      pos.fromBufferAttribute(position,i).applyMatrix4(matrix);
      norm.fromBufferAttribute(normal,i).applyMatrix3(normalMatrix).normalize();
      this.positions.push(pos.x,pos.y,pos.z);
      this.normals.push(norm.x,norm.y,norm.z);
      this.colors.push(color.r,color.g,color.b);this.glows.push(glow);
    }
    if (shape.index) {
      for (const i of shape.index.array) this.indices.push(start+i);
    } else {
      for (let i=0;i<position.count;i++) this.indices.push(start+i);
    }
  }
  box(...args) { this.part(box,...args); }
  triangle(a,b,c,tint){
    const start=this.positions.length/3;
    norm.fromArray(b).sub(pos.fromArray(a)).cross(translation.fromArray(c).sub(pos)).normalize();
    color.set(tint);
    for(const point of [a,b,c]){
      this.positions.push(...point);this.normals.push(norm.x,norm.y,norm.z);
      this.colors.push(color.r,color.g,color.b);this.glows.push(luminous.has(tint)?1:0);
    }
    this.indices.push(start,start+1,start+2);
  }
  plaster(x,y,z,w,h,d,tint){
    const start=this.positions.length;
    this.box(x,y,z,w,h,d,tint);
    // Bake the warmer top edge and shaded foot of the wall into its existing corners.
    for(let i=start;i<this.colors.length;i+=3){
      const top=this.positions[i+1]>y, factor=top?1.025:.79;
      this.colors[i]*=factor;this.colors[i+1]*=factor;this.colors[i+2]*=top?1:.84;
    }
  }
  panel(x,y,z,w,h,tint,ry=0,rz=0){this.part(panel,x,y,z,w,h,1,tint,0,ry,rz);}
  cylinder(x,y,z,top,bottom,height,tint,sides=10,rx=0,ry=0,rz=0) {
    const key = 'c'+[top,bottom,sides].join('/');
    const shape = form(key,()=>new T.CylinderGeometry(top,bottom,1,sides));
    this.part(shape,x,y,z,1,height,1,tint,rx,ry,rz);
  }
  oval(x,y,z,w,h,d,tint,rx=0,ry=0,rz=0) {
    const shape = this.lowDetail ? form('oval-low',()=>new T.SphereGeometry(.5,7,4)) : form('oval',()=>new T.SphereGeometry(.5,10,7));
    this.part(shape,x,y,z,w,h,d,tint,rx,ry,rz);
  }
  dome(x,y,z,w,h,tint) {
    const shape = form('dome',()=>new T.SphereGeometry(1,14,5,0,Math.PI*2,0,Math.PI/2));
    this.part(shape,x,y,z,w,h,w,tint);
  }
  // Extruded semi-circular masonry band with an open center.
  arch(x,y,z,inner,outer,depth,tint,ry=0) {
    const shape = form('arch'+inner+'/'+outer,()=>{
      const path = new T.Shape();
      path.absarc(0,0,outer,0,Math.PI,false);
      path.lineTo(-inner,0); path.absarc(0,0,inner,Math.PI,0,true); path.closePath();
      const g = new T.ExtrudeGeometry(path,{depth:1,bevelEnabled:false,curveSegments:9});
      return g.translate(0,0,-.5);
    });
    this.part(shape,x,y,z,1,1,depth,tint,0,ry);
  }
  mesh() {
    const g = new T.BufferGeometry();
    g.setAttribute('glow',new T.Float32BufferAttribute(this.glows,1));
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    g.setIndex(this.indices); g.computeBoundingSphere();
    return new T.Mesh(g,surface);
  }
}

export function blobTexture() {
  const canvas = document.createElement('canvas'); canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d'), grad=ctx.createRadialGradient(32,32,2,32,32,32);
  grad.addColorStop(0,'rgba(175,175,175,.72)'); grad.addColorStop(.5,'rgba(177,177,177,.42)');
  grad.addColorStop(1,'rgba(177,177,177,0)'); ctx.fillStyle=grad; ctx.fillRect(0,0,64,64);
  const tex=new T.CanvasTexture(canvas); tex.colorSpace=T.SRGBColorSpace; return tex;
}
export function pickupLightTexture(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(32,32,1,32,32,32);
  for(const [at,opacity] of [[0,.96],[.28,.66],[.53,.27],[.59,.43],[.66,.17],[1,0]])
    g.addColorStop(at,'rgba(255,255,255,'+opacity+')');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  return new T.CanvasTexture(canvas);
}
