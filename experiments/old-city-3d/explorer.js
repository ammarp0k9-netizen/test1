import {Group} from './vendor/three.module.min.js';
import {Batch} from './geometry.js';
import {slideAmount} from './course.js';

export function explorer(palette) {
  function joint(parent,x,y,z,build) {
    const parts=new Batch(); build(parts);
    const mesh=parts.mesh(); mesh.position.set(x,y,z); parent.add(mesh); return mesh;
  }
  const root=new Group(), body=new Group();
  root.add(body);
  const {main, shade, trim, skin, hair, legs}=palette;
  const boot='#493d3a', pack='#205565', leather='#9b6845';
  const torso=joint(body,0,0,0,b=>{
    b.oval(0,.26,0,.66,.68,.43,main,-.07);
    b.oval(0,.03,0,.52,.32,.36,legs);
    b.oval(0,.11,.005,.58,.115,.40,leather);
    b.oval(0,.55,-.025,.46,.15,.39,trim);
    b.box(-.20,.38,.14,.07,.44,.07,leather,-.12,0,-.17);
    b.box(.20,.38,.14,.07,.44,.07,leather,-.12,0,.17);
    b.oval(0,.32,.205,.49,.51,.23,pack,.07);
    b.box(0,.27,.277,.39,.26,.12,shade);
    b.oval(0,.44,.269,.48,.21,.17,'#487f7c');
    b.box(0,.36,.348,.105,.105,.025,trim,0,0,Math.PI/4);
    b.box(0,.36,.366,.05,.05,.018,'#fff0b9',0,0,Math.PI/4);
    b.oval(-.26,.25,.20,.10,.22,.105,'#c4ab74');
    b.oval(0,.10,.20,.46,.13,.16,'#bd945e');
  });
  const head=joint(torso,0,.63,-.02,b=>{
    b.oval(0,.12,-.012,.43,.48,.39,skin);
    b.oval(0,.23,.006,.465,.34,.424,hair,-.16);
    b.oval(0,.146,.13,.394,.19,.191,hair,.17);
    b.oval(0,.186,.012,.478,.074,.434,trim);
    b.oval(-.07,.324,-.09,.32,.13,.27,hair,-.18,0,-.21);
    for(const side of [-1,1]){
      b.oval(side*.202,.125,-.005,.071,.104,.09,skin);
      b.oval(side*.09,.14,-.191,.044,.04,.018,hair);
    }
  });
  const limbs=[-1,1].map(side=>{
    const arm=joint(torso,side*.286,.469,-.01,b=>{
      b.oval(0,-.105,0,.202,.306,.211,main);
      b.oval(0,-.202,0,.169,.096,.174,trim);
    });
    const elbow=joint(arm,0,-.226,0,b=>{
      b.oval(0,-.114,0,.128,.263,.144,skin);
      b.oval(0,-.227,0,.144,.129,.145,leather);
    });
    const thigh=joint(body,side*.145,0,0,b=>{
      b.oval(0,-.177,0,.222,.425,.238,legs);
      b.box(side*.08,-.16,.01,.05,.138,.151,shade,0,0,side*.08);
    });
    const shin=joint(thigh,0,-.357,0,b=>{
      b.oval(0,-.123,0,.167,.309,.174,legs);
      b.oval(0,-.247,0,.181,.182,.189,boot);
      b.oval(0,-.189,0,.188,.073,.193,leather);
    });
    const foot=joint(shin,0,-.298,0,b=>{
      b.oval(0,-.022,-.045,.195,.143,.318,boot);
      b.oval(0,-.065,-.044,.201,.067,.327,'#7b604b');
    });
    return {side,arm,elbow,thigh,shin,foot};
  });
  let air=0;
  function pose(state,dt,idle=false) {
    const {phase,roll,landing,y,vx,vy}=state;
    const tuck=slideAmount(roll);
    air+=(Number(y>.025)-air)*(1-Math.exp(-dt*18));
    const stride=idle ? .18 : 1, wave=Math.sin(phase+(idle?.72:0)), lift=.027*(1-Math.cos(phase*2))*stride;
    root.position.set(state.x,y+.015,0);
    body.position.set(wave*.018*stride,.752+lift-.049*landing-.33*tuck,0);
    body.rotation.set(-.105-.82*tuck-.06*air, -.045*wave*stride, -.024*vx+.027*wave*stride);
    torso.rotation.y=.13*wave*stride;
    head.rotation.set(.09+.50*tuck,-.07*wave*stride,-body.rotation.z*.33);
    for(const leg of limbs){
      const s=wave*leg.side, c=Math.cos(phase)*leg.side;
      const swing=s*.80*stride, airborne=leg.side>0?.93:.22;
      leg.thigh.rotation.x=swing*(1-air)*(1-tuck)+air*airborne+tuck*1.27+.24*landing;
      leg.shin.rotation.x=-.14-Math.max(0,-c)*.93*stride*(1-air)*(1-tuck)-air*(leg.side>0?1.0:1.29)-tuck*1.63-.44*landing;
      leg.foot.rotation.x=-.52*(leg.thigh.rotation.x+leg.shin.rotation.x);
      leg.arm.rotation.set(-s*.72*stride*(1-air)-.10-air*.17-tuck*.41,0,leg.side*(.12+air*.19));
      leg.elbow.rotation.x=.77+.26*Math.max(0,-s)+air*.29+tuck*.54;
    }
    torso.rotation.x=Math.max(-.10,Math.min(.12,-vy*.014));
  }
  return {root,pose};
}
