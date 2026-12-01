import {Batch} from './geometry.js';
const wood='#a36c47', beam='#784d39', gold='#e4ae58', cream='#f7d49b';
function wheel(b,x,z,r){
  b.cylinder(x,r+.03,z,r,r,.20,'#42454a',12,0,0,Math.PI/2);
  b.cylinder(x+Math.sign(x)*.11,r+.03,z,r*.54,r*.54,.055,'#bb9864',9,0,0,Math.PI/2);
}
function crate(b,x,y,z,w,h,d){
  b.box(x,y,z,w,h,d,'#b78351');
  for(const side of [-1,1]) {
    b.box(x+side*(w*.43),y,z+d*.51,.074,h+.02,.07,beam);
    b.box(x,y+side*h*.41,z+d*.51,w+.02,.07,.07,'#d6a868');
  }
  b.box(x,y,z+d*.54,.078,Math.hypot(w*.76,h*.74),.05,cream,0,0,-Math.atan2(w,h));
}
function barrier(b){
  for(const s of [-1,1]){
    b.box(s*.68,.32,0,.13,.64,.18,beam);
    b.box(s*.68,.071,0,.25,.14,.60,beam);
  }
  b.box(0,.56,0,1.72,.49,.18,'#ac503d');
  b.box(0,.81,0,1.78,.065,.25,cream);
  for(const x of [-.60,-.2,.2,.6])b.box(x,.55,.098,.15,.44,.028,cream,0,0,-.38);
}
function truck(b){
  const enamel='#437c7c', steel='#394e53';
  b.box(0,.54,0,1.67,.27,3.98,steel);
  for(const x of [-.80,.80])for(const z of [-1.22,1.14])wheel(b,x,z,.405);
  // Rounded cab, split windshield, headlights, bumper and slatted cargo bed.
  b.box(0,1.00,1.18,1.70,.69,1.54,enamel);
  b.box(0,1.34,1.66,1.53,.105,.65,'#639592');
  b.box(0,1.59,.92,1.54,.58,1.00,enamel);
  b.box(0,1.66,1.432,1.33,.377,.04,'#405e66');
  for(const side of [-1,1]){
    b.box(side*.32,1.66,1.457,.578,.30,.015,'#698e95');
    b.box(side*.32+.085,1.66,1.469,.061,.285,.012,'#9db2aa',0,0,-.48);
  }
  b.box(0,1.66,1.464,.055,.394,.035,cream);
  for(const s of [-1,1]){
    b.box(s*.778,1.63,.92,.032,.34,.61,'#405e66');
    b.cylinder(s*.62,1.09,1.971,.144,.144,.07,steel,10,Math.PI/2);
    b.cylinder(s*.62,1.09,2.017,.111,.111,.045,'#ffe3a7',10,Math.PI/2);
    b.box(s*.76,.89,1.97,.100,.073,.055,'#d58a48');
    b.box(s*.87,1.32,1.09,.16,.09,.11,steel);
    b.box(s*.86,1.56,1.06,.11,.19,.18,steel);
    b.box(s*.80,.88,-.79,.12,.33,2.42,enamel);
    for(let i=0;i<3;i++)b.box(s*.82,1.21+i*.18,-.79,.09,.14,2.40,wood);
  }
  b.box(0,1.90,.90,1.72,.12,1.13,cream);
  b.box(0,.82,2.01,.83,.20,.09,steel);
  b.box(0,1.12,1.971,.09,.09,.033,cream,0,0,Math.PI/4);
  for(let i=-2;i<=2;i++)b.box(i*.128,.83,2.065,.038,.15,.022,'#d7bb8b');
  b.box(0,.64,2.07,1.78,.14,.14,'#c5b99d');
  b.box(0,.92,-.72,1.64,.18,2.47,wood);
  crate(b,-.31,1.38,-.46,.79,.78,1.13);
  crate(b,.35,1.35,-1.19,.68,.73,.89);
  // Canvas cover over the rear half maintains a tall, readable silhouette.
  for(const s of [-1,1])b.box(s*.79,1.76,-1.35,.07,1.15,.09,beam);
  b.box(0,2.34,-1.30,1.78,.18,1.41,'#d29b60');
  for(const s of [-1,1])b.box(s*.87,2.21,-1.3,.07,.19,1.4,cream);
}
function cart(b){
  for(const x of [-.7,.7])for(const z of [-.52,.54])wheel(b,x,z,.29);
  b.box(0,.48,0,1.40,.18,1.75,beam);
  crate(b,-.24,.83,.25,.8,.59,.87);
  crate(b,.31,.86,-.42,.63,.67,.69);
  b.cylinder(-.29,1.22,-.52,.26,.31,.53,'#ad6951',9);
  b.cylinder(-.29,1.51,-.52,.18,.17,.08,cream,9);
  b.box(0,.7,.92,1.4,.28,.08,wood);
}
function awning(b){
  for(const s of [-1,1]){
    b.box(s*.97,.91,0,.12,1.82,.16,beam);
    b.box(s*.97,.10,0,.24,.2,.54,wood);
  }
  b.box(0,1.83,0,2.09,.14,.51,beam);
  for(let i=0;i<7;i++){
    const x=(i-3)*.286,t=i%2?'#e7b178':'#ac5945';
    b.box(x,1.50,0,.29,.71,.39,t);
    b.box(x,1.14,.026,.29,.10,.42,cream);
  }
  for(const s of [-1,1])b.box(s*.115,1.48,.217,.06,.34,.042,'#fff2c5',0,0,-s*.72);
}
function coin(b){
  b.cylinder(0,0,0,.209,.209,.076,'#ae7529',10,Math.PI/2);
  b.cylinder(0,0,.047,.187,.187,.034,'#f9bc43',10,Math.PI/2);
  b.cylinder(0,0,-.047,.187,.187,.034,'#f9bc43',10,Math.PI/2);
  for(const s of [-1,1]) b.box(0,0,s*.069,.147,.147,.03,'#ffedac',0,0,Math.PI/4);
}
export function propGeometry(kind) {
  const b=new Batch(); ({barrier,truck,cart,awning,coin})[kind](b); return b.mesh().geometry;
}
