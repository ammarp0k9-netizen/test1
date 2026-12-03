import {beam} from './landscapes.js';

// Bind-space clothing and equipment, baked into the same skinned draw as the body.
export function costume(p,detail){
  const id=p.id,cap=p.main,hair=p.hair,trim=p.trim;
  detail('head',b=>{
    if(!['diver','alpinist'].includes(id))for(const s of [-1,1])b.oval(s*.165,1.592,-.019,.059,.090,.060,p.skin);
    if(id==='diver'){
      b.oval(0,1.638,-.022,.46,.47,.425,'#ae764f');
      b.cylinder(0,1.451,-.015,.174,.193,.055,'#6d4f40',12);
      b.cylinder(0,1.632,-.192,.151,.151,.066,'#dfb27d',14,Math.PI/2);
      b.cylinder(0,1.632,-.228,.122,.122,.017,'#294e54',14,Math.PI/2);
      b.oval(-.035,1.669,-.241,.093,.030,.012,'#7da5a3',0,0,-.36);
      for(const side of [-1,1])b.cylinder(side*.214,1.63,0,.069,.069,.045,'#deaf75',10,0,0,Math.PI/2);
    }else if(id==='mechanic'){
      b.dome(0,1.705,-.012,.188,.154,cap);
      b.oval(0,1.719,-.058,.39,.051,.41,trim);
      b.oval(0,1.735,-.081,.385,.041,.42,cap);
      for(let i=0;i<5;i++)b.oval(-.102-i*.008,1.62-i*.052,.12+i*.007,.083-i*.006,.088,.085,hair,0,0,i%2?.25:-.25);
      b.oval(-.137,1.408,.154,.062,.035,.065,trim);
    }else if(id==='ranger'){
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;b.oval(.142*Math.cos(a),1.722+.028*Math.sin(a*3),-.004+.137*Math.sin(a),.108,.14,.11,i%3?hair:'#443438',0,a);
      }
      b.oval(.012,1.797,.008,.29,.119,.24,hair);
    }else if(id==='alpinist'){
      b.dome(0,1.698,-.015,.193,.148,'#58779a');
      b.cylinder(0,1.707,-.012,.19,.19,.062,trim,16);
      for(const side of [-1,1])b.oval(side*.164,1.628,.005,.068,.153,.10,trim);
      b.oval(0,1.862,0,.092,.083,.09,trim);
    }else if(id==='nomad'){
      b.oval(0,1.756,-.006,.398,.208,.368,'#d8ab7c');
      for(let i=0;i<3;i++)b.oval(0,1.707+i*.039,-.005,.405-i*.018,.077,.371-i*.015,i%2?'#eac59b':'#b98463',0,0,i%2?.15:-.12);
      b.oval(.135,1.615,.091,.081,.16,.079,'#b98463',-.2);
    }else if(id==='courier'){
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;b.cylinder(.113*Math.cos(a),1.802+.021*Math.sin(a),.102*Math.sin(a),.003,.076,.21,i%3?hair:'#f2a4ce',6,-.39,a,.43*Math.cos(a));
      }
      b.box(.17,1.64,-.026,.031,.047,.097,trim);
    }
  });
  detail('chest',b=>{
    if(id==='mechanic'){
      for(const s of [-1,1])for(const z of [-.131,.137])beam(b,s*.162,1.312,z,s*.096,1.087,z,.043,'#344755');
      b.oval(0,1.045,-.142,.32,.32,.044,'#344755');b.box(0,1.108,-.165,.17,.086,.019,'#556c78');
    }else if(id==='ranger'){
      b.cylinder(0,1.176,.011,.17,.31,.347,cap,15);
      b.cylinder(0,1.016,.011,.301,.31,.031,'#9ba66d',15);
      for(const z of [-.205,.213])b.oval(.031,1.25,z,.056,.118,.027,'#c1ce84',0,0,-.66);
    }else if(id==='alpinist'){
      b.oval(0,1.315,-.012,.435,.14,.335,trim);
      for(const y of [.96,1.055,1.15])b.oval(0,y,-.017,.482,.115,.304,cap);
      b.oval(0,1.081,.152,.31,.37,.152,'#365f7b');
      for(const dx of [-.014,.012])for(let j=0;j<10;j++){
        const a=j*Math.PI/5,c=a+Math.PI/5;
        beam(b,dx+.074*Math.cos(a),1.10+.12*Math.sin(a),.231,dx+.074*Math.cos(c),1.10+.12*Math.sin(c),.231,.016,'#efba7f');
      }
    }else if(id==='nomad'){
      b.oval(0,1.357,-.016,.339,.126,.288,'#ae6254');
      b.oval(.11,1.23,.118,.115,.244,.054,'#a45449',-.15,0,.24);
    }else if(id==='courier'){
      for(const z of [-.15,.155])beam(b,-.163,1.297,z,.165,.896,z,.044,'#342d4a');
      b.box(.122,.968,.162,.224,.176,.091,'#354258',0,0,.14);
      b.box(.119,1.006,.214,.206,.042,.015,trim,0,0,.14);
      for(const s of [-1,1])b.oval(s*.209,1.249,0,.101,.16,.20,'#ac69a2');
    }else if(id==='diver'){
      b.oval(0,1.083,.168,.26,.405,.218,'#ac7952');
      for(const y of [.98,1.17])b.oval(0,y,.174,.268,.049,.224,'#344e50');
      for(const s of [-1,1]){
        beam(b,s*.119,1.23,.18,s*.153,1.37,.159,.032,'#30494a');
        beam(b,s*.153,1.37,.159,s*.103,1.49,.123,.034,'#30494a');
      }
    }
  });
  if(id==='diver'||id==='alpinist')for(const s of [-1,1]){
    const n=s<0?'L':'R';
    detail('arm'+n,b=>b.oval(s*.265,1.159,0,.194,.242,.208,cap,0,0,s*.23));
    detail('elbow'+n,b=>{
      b.oval(s*.299,.924,-.013,.148,.233,.156,cap);
      b.oval(s*.305,.822,-.018,.143,.045,.147,id==='diver'?'#c39363':trim);
    });
  }
  detail('hips',b=>{
    if(id==='nomad')for(const s of [-1,1]){
      b.cylinder(s*.108,.749,.012,.119,.144,.223,s>0?'#b78460':'#d9b17f',12,0,0,s*.10);
      b.oval(s*.129,.675,.058,.246,.214,.238,s>0?'#b78460':'#d9b17f',0,0,s*.13);
    }
    b.oval(0,.86,0,.45,.063,.324,id==='courier'?trim:'#705540');
    if(id==='mechanic'){
      b.box(-.174,.824,.112,.126,.135,.094,'#966b4d');
      beam(b,.145,.79,.124,.191,.915,.149,.024,'#cad2ca');
      for(const s of [-1,1])beam(b,.191,.915,.149,.191+s*.023,.946,.15,.016,'#cad2ca');
    }
  });
}
