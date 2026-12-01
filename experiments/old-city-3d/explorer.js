import {Group,Vector3} from './vendor/three.module.min.js';
import {makeExplorer} from './explorer-model.js';
import {tuckOf} from './motion.js';

export function explorer(palette){
  const {mesh,rig,probes}=makeExplorer(palette),root=new Group();
  root.add(mesh);
  let air=0,previousSpin=0,previousTuck=0,residual=0,residualTuck=0,lastRound=null;
  const sole=new Vector3();
  function pose(s,dt,idle=false){
    if(lastRound!==s){air=residual=residualTuck=previousTuck=previousSpin=0;lastRound=s;}
    const rawTuck=tuckOf(s), progress=s.roll?1-s.roll/s.tuning.roll:0;
    if(!s.roll && !s.grounded && previousTuck>0){
      residual=Math.atan2(Math.sin(previousSpin),Math.cos(previousSpin));residualTuck=previousTuck;
    }
    residual*=Math.exp(-dt*35);residualTuck*=Math.exp(-dt*32);
    const spin=progress*progress*(3-2*progress)*2*Math.PI+residual,tuck=Math.max(rawTuck,residualTuck);
    previousTuck=rawTuck;previousSpin=spin;
    const turn=s.turn, phase=s.phase+(idle?.69:0), wave=Math.sin(phase);
    const stride=idle?.16:1, up=Math.max(-1,Math.min(1,s.vy/11)), dive=Number(s.diving);
    air+=(Number(!s.grounded)-air)*(1-Math.exp(-dt*26));
    const sideHit=s.impact?.kind==='side'?Math.sin((s.elapsed-s.impact.startedAt)*.031)*.22:0;
    const bob=(1-Math.cos(phase*2))*.023*stride*(1-tuck)*(1-air);
    const protectedNow=s.elapsed<s.invulnerableUntil;
    const pulse=protectedNow?.17+.15*Math.cos(s.elapsed*.036):0;
    mesh.material.emissive.setRGB(pulse,pulse*.77,pulse*.42);
    root.position.set(s.x,s.y+.01,0);
    rig.hips.position.set(wave*.030*stride*(1-air),.795+bob-.074*s.landing-.26*tuck+.17*tuck*Math.sin(spin*.5),.105*tuck);
    rig.hips.rotation.set(-.055-spin,-.23*turn+.074*wave*stride,-.14*turn+.023*wave*stride+sideHit);
    rig.spine.rotation.set(-.080-.99*tuck-.17*dive-.09*s.landing,-.18*turn-.125*wave*stride,-.04*turn);
    rig.chest.rotation.set(-.53*tuck+.11*up,.093*wave*stride-.14*turn,0);
    rig.head.rotation.set(.09-.66*tuck+.054*up,-.62*turn-.072*wave*stride,.08*turn-.26*sideHit);
    for(const side of [-1,1]){
      const n=side<0?'L':'R', pulse=wave*side, recovery=Math.max(0,-Math.cos(phase)*side);
      const drive=pulse*.94*stride*(1-air)*(1-tuck);
      const hip=drive+air*((side>0?1.04:.30)+.30*up+.28*dive)+tuck*2.12+.22*s.landing;
      const knee=-.12-1.05*recovery*stride*(1-air)*(1-tuck)-air*(side>0?1.12:1.39)-2.32*tuck-.36*s.landing;
      rig['leg'+n].rotation.set(hip,-.063*turn,side*.019+.07*turn);
      rig['knee'+n].rotation.x=knee;
      rig['foot'+n].rotation.x=-.61*(hip+knee)+.12*pulse*(1-air);
      rig['arm'+n].rotation.set(-.74*pulse*stride*(1-air)-.07+air*(.60*up-.17)+.60*tuck,0,side*(.09+air*.20)+turn*.15);
      rig['elbow'+n].rotation.x=.83+.28*Math.max(0,-pulse)+air*.28+tuck*.71;
      rig['hand'+n].rotation.z=side*(.08+.13*tuck);
    }
    if(s.roll){
      root.updateMatrixWorld(true);let lowest=Infinity;
      for(const i of probes){mesh.getVertexPosition(i,sole);lowest=Math.min(lowest,sole.y);}
      rig.hips.position.y-=lowest;
    }
  }
  return {root,pose};
}
