// Physical map IDs match the site's runner-maps catalog. Districts are local
// stretches of a map and never consume a map transition or a traffic RNG draw.
export const worlds={
 classic:{district:'جسر القناطر',hazard:'مظلّة السوق',action:'duckwall',hint:'تدحرج تحت مظلّة السوق',road:'#d5ae90',sky:'#78a7b8',fog:'#efcaa7',night:'#435578',edge:'#bc946b',trim:'#397275'},
 volcano:{district:'معبر الحمم',hazard:'صدع الحمم',action:'low',hint:'اقفز فوق صدع الحمم',road:'#443741',sky:'#483747',fog:'#d08669',night:'#5b3542',edge:'#332631',trim:'#e9984f'},
 forest:{district:'درب تيجان السرو',hazard:'غصن متأرجح',action:'duckwall',hint:'تدحرج تحت الغصن المتأرجح',road:'#835f40',sky:'#74a99d',fog:'#acc494',night:'#38574f',edge:'#3d5e40',trim:'#cfa46a'},
 summit:{district:'صدع النهر الجليدي',hazard:'حافّة جليدية',action:'low',hint:'اقفز فوق حافّة الجليد المتشقّق',road:'#c2d9e0',sky:'#628eac',fog:'#d1e4eb',night:'#4d6783',edge:'#638a9f',trim:'#e99b46'},
 desert:{district:'فناء المعبد المدفون',hazard:'بوابة حجرية هابطة',action:'duckwall',hint:'تدحرج تحت عتب المعبد الهابط',road:'#d6ad70',sky:'#99b5b8',fog:'#edc296',night:'#635064',edge:'#a37750',trim:'#48888b'},
 harbor:{district:'حوض إصلاح السفن',hazard:'حاوية معلّقة',action:'duckwall',hint:'تدحرج تحت الحاوية المعلّقة',road:'#61757a',sky:'#709caa',fog:'#afc6c5',night:'#3b556c',edge:'#354e58',trim:'#e5aa56'},
 neon:{district:'حلقة القطار المعلّق',hazard:'ماسح ضوئي',action:'low',hint:'اقفز فوق الشعاع أو مرّ وقت انطفائه',road:'#333347',sky:'#28243f',fog:'#826a92',night:'#312745',edge:'#242539',trim:'#57dedc'}
};
export const worldIds=Object.freeze(Object.keys(worlds));
// Lead times are in seconds so the complete silhouette is readable at any road speed.
export function hazardProgress(eta,start,settled){
 const t=Math.min(1,Math.max(0,(start-eta)/(start-settled)));
 return t*t*(3-2*t);
}
export function beamPower(e,elapsed){
 const phase=((elapsed+e.id*179)%2600)/2600;
 return Math.min(1,Math.max(0,Math.min(phase,.70-phase)*11));
}
export function openSignature(e,elapsed){return e.signature==='neon' && beamPower(e,elapsed)<.58;}
export function mapAt(s,ahead=0){
 const t=s.gate||s.mapTunnel;
 return t?.destination?(ahead<t.z+t.length-56?t.mapId:t.destination):s.mapId;
}
export function districtAt(worldDistance,entry=0){
 const block=Math.floor((worldDistance-entry+9)/18);
 const cycle=((block%23)+23)%23;
 return block>=0 && cycle>=8 && cycle<16;
}
