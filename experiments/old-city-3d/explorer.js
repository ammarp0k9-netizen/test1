import {Group,Vector3} from './vendor/three.module.min.js';
import {makeExplorer} from './explorer-model.js';
import {tuckOf} from './motion.js';

export function explorer(palette){
  const {mesh,rig,probes}=makeExplorer(palette),root=new Group();
  root.add(mesh);
  root.scale.setScalar(.89);
  let air=0,previousSpin=0,previousTuck=0,residual=0,residualTuck=0,lastRound=null;
  let wasGrounded=true,lead=1,airTime=0;
  const sole=new Vector3(), toe=new Vector3(), heel=new Vector3();
  const contacts=[new Vector3(),new Vector3()];
  const ankles=[rig.footL,rig.footR];
  function pose(s,dt,idle=false){
    if(lastRound!==s){air=residual=residualTuck=previousTuck=previousSpin=airTime=0;wasGrounded=true;lastRound=s;}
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
    if(!s.grounded&&wasGrounded){lead=Math.cos(phase)>0?1:-1;airTime=0;}
    wasGrounded=s.grounded;if(!s.grounded)airTime+=dt;
    const rise=Math.max(0,up)*air,fall=Math.max(0,-up)*air;
    const balance=fall*(.65+.35*Math.min(1,s.roofOrigin))*(1-dive*.75);
    const compress=Math.sin(Math.PI*(1-s.landing)**.68)*s.impactPower*(1-tuck);
    const hitAge=s.impact?.kind==='side'?(s.elapsed-s.impact.startedAt)/470:1;
    const flinch=Math.sin(Math.PI*Math.min(1,hitAge)**.55)*(1-Math.min(1,hitAge));
    const sideHit=flinch*(s.impact?.direction||0)*.34;
    const bob=(1-Math.cos(phase*2))*.023*stride*(1-tuck)*(1-air);
    const protectedNow=s.elapsed<s.invulnerableUntil;
    const pulse=protectedNow?.17+.15*Math.cos(s.elapsed*.036):0;
    mesh.material.emissive.setRGB(pulse,pulse*.77,pulse*.42);
    root.position.set(s.x,s.y+.01,0);
    rig.hips.position.set(wave*.034*stride*(1-air),.795+bob-.13*compress-.26*tuck+.17*tuck*Math.sin(spin*.5),.105*tuck);
    rig.hips.rotation.set(-.055-spin,-.23*turn+.074*wave*stride,-.14*turn+.023*wave*stride+sideHit);
    rig.spine.rotation.set(-.09-.99*tuck-.27*dive-.34*compress,-.18*turn-.125*wave*stride,-.04*turn-.6*sideHit);
    rig.chest.rotation.set(-.53*tuck+.13*up-.12*compress,.093*wave*stride-.14*turn+.16*lead*rise,.22*sideHit);
    rig.head.rotation.set(.09-.66*tuck+.085*up+.10*compress,-.62*turn-.072*wave*stride+.30*sideHit,.08*turn-.85*sideHit);
    for(const side of [-1,1]){
      const n=side<0?'L':'R', pulse=wave*side, recovery=Math.max(0,-Math.cos(phase)*side);
      const drive=pulse*.94*stride*(1-air)*(1-tuck);
      const front=side===lead;
      const hip=drive+air*((front?1.08:.24)+.32*up+.28*dive)+tuck*2.12+.60*compress;
      const knee=-.12-1.05*recovery*stride*(1-air)*(1-tuck)-air*(front?1.15:1.38)-2.32*tuck-.98*compress;
      rig['leg'+n].rotation.set(hip,-.063*turn,side*.019+.07*turn);
      rig['knee'+n].rotation.x=knee;
      rig['foot'+n].rotation.x=-.61*(hip+knee)+.12*pulse*(1-air);
      const sweep=rise*(front?-.72:1.08)+balance*(.28+.10*Math.sin(airTime*7+side))-.69*compress;
      rig['arm'+n].rotation.set(-.82*pulse*stride*(1-air)-.07+sweep+.64*tuck-.40*flinch,
        side*(.16*balance+.08*compress),side*(.10+.89*balance+.34*compress+.70*flinch)+turn*.20);
      rig['elbow'+n].rotation.x=.77+.35*Math.max(0,-pulse)+rise*(front?.19:.68)-.50*balance+.70*tuck+.26*compress;
      rig['hand'+n].rotation.z=side*(.08+.13*tuck);
    }
    // Keep the supporting boot on the surface through the stance phase.
    root.updateMatrixWorld(true);
    let lowestSole=Infinity;
    for(let i=0;i<ankles.length;i++){
      const matrix=ankles[i].matrixWorld;
      toe.set(0,-.087,-.19).applyMatrix4(matrix);
      heel.set(0,-.087,.075).applyMatrix4(matrix);
      contacts[i].copy(toe.y<heel.y?toe:heel);
      lowestSole=Math.min(lowestSole,contacts[i].y);
    }
    if(s.grounded&&!s.roll){
      const correction=s.y+.009-lowestSole;
      rig.hips.position.y+=correction/root.scale.y;
      for(const p of contacts)p.y+=correction;
    }
    if(s.roll){
      root.updateMatrixWorld(true);let lowest=Infinity;
      for(const i of probes){mesh.getVertexPosition(i,sole);lowest=Math.min(lowest,sole.y);}
      rig.hips.position.y-=lowest;
    }
  }
  return {root,pose,contacts};
}
