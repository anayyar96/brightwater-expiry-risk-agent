// ---- Halverson General Hospital: synthetic, fictional data ----
const DEPTS=[{id:'ED',name:'Emergency Department',short:'ED'},{id:'IR',name:'Interventional Radiology',short:'IR'}];
const VENDOR='Brightwater Medical';
const SKUS=[
 {id:'BW-2201',name:'Antimicrobial foam dressing 10×10 cm',cost:14,use:{ED:6,IR:1.5}},
 {id:'BW-3105',name:'Silicone border dressing 15×15 cm',cost:11,use:{ED:5,IR:2}},
 {id:'BW-8020',name:'Chlorhexidine skin prep 26 mL',cost:6,use:{ED:12,IR:4}},
 {id:'BW-7150',name:'Skin stapler 35W',cost:28,use:{ED:1.2,IR:0}},
 {id:'BW-7002',name:'Laparotomy sponge, X-ray detectable (5)',cost:9,use:{ED:3,IR:2}},
 {id:'BW-6030',name:'Absorbable hemostat 5×7 cm',cost:96,use:{ED:0.3,IR:1}},
 {id:'BW-8230',name:'Surgical sealant 2 mL',cost:265,use:{ED:0,IR:0.4}},
 {id:'BW-5120',name:'Sterile drape pack',cost:42,use:{ED:0.8,IR:2.5}},
 {id:'BW-6045',name:'Collagen wound matrix 4×4 cm',cost:410,use:{ED:0.1,IR:0.25}},
 {id:'BW-6610',name:'Vascular closure device 6F',cost:210,use:{ED:0,IR:0.4}},
 {id:'BW-6720',name:'Detachable embolization coil',cost:640,use:{ED:0,IR:0.08}}];
SKUS.forEach((s,i)=>{const b='008500124'+String(i*10+1).padStart(4,'0');s.gtin=b+gtinCheck(b)});
// on the shelf at go-live: [lot, dept, sku, qty, days to expiry]
const SEED_LOTS=[
 ['L250101','ED','BW-2201',400,140],['L250102','ED','BW-2201',300,38],
 ['L250111','ED','BW-3105',600,75],
 ['L250121','ED','BW-8020',900,200],['L250122','ED','BW-8020',500,22],
 ['L250131','ED','BW-7150',160,95],
 ['L250141','ED','BW-7002',300,260],
 ['L250151','ED','BW-6030',60,70],
 ['L250161','ED','BW-5120',90,55],
 ['L250171','ED','BW-6045',30,100],
 ['L250201','IR','BW-6030',80,160],['L250202','IR','BW-6030',50,45],
 ['L250211','IR','BW-8230',40,65],['L249990','IR','BW-8230',3,-6],
 ['L250221','IR','BW-5120',200,120],
 ['L250231','IR','BW-6045',25,300],['L250232','IR','BW-6045',8,85],
 ['L250241','IR','BW-2201',120,50],
 ['L250251','IR','BW-7002',100,33],
 ['L250261','IR','BW-8020',300,28],
 ['L250271','IR','BW-3105',150,180],
 ['L250281','IR','BW-6610',60,80],
 ['L250291','IR','BW-6720',24,110]];
// today's inbound delivery (receipt confirmed, product already on the shelf, nothing recorded)
const INBOUND=[{po:'PO-4410221',line:1,dept:'ED',sku:'BW-2201',lot:'L250301',days:210,qty:200},
 {po:'PO-4410221',line:2,dept:'IR',sku:'BW-8230',lot:'L250311',days:48,qty:40},
 {po:'PO-4410221',line:3,dept:'ED',sku:'BW-6030',lot:'L250321',days:365,qty:20}];
function analyze(lots,today){
 const sku=id=>SKUS.find(s=>s.id===id);const out=[];
 const live=lots.filter(l=>l.qty>0);
 for(const L of live){
  const s=sku(L.sku),d=Math.round((L.exp-today)/864e5);
  if(d>120)continue;
  if(d<0){out.push({...L,days:d,rate:s.use[L.dept],ahead:0,usable:0,left:L.qty,value:L.qty*s.cost,action:'Pull now',to:null,moveQty:0,recovered:0});continue}
  const rate=s.use[L.dept]||0;
  const ahead=live.filter(o=>o!==L&&o.dept===L.dept&&o.sku===L.sku&&o.exp<L.exp&&o.exp>=today).reduce((a,o)=>a+o.qty,0);
  const usable=Math.min(L.qty,Math.max(0,Math.floor(rate*d-ahead)));
  const left=L.qty-usable;if(left<=0)continue;
  const value=left*s.cost;if(value<250)continue;
  const a={...L,days:d,rate,ahead,usable,left,value,action:'',to:null,moveQty:0,recovered:0};
  const other=L.dept==='ED'?'IR':'ED',orate=s.use[other]||0;
  if(orate>0&&d>=14){
   const oon=live.filter(o=>o.dept===other&&o.sku===L.sku&&o.exp<=L.exp&&o.exp>=today).reduce((x,o)=>x+o.qty,0);
   const spare=Math.floor(orate*(d-2)-oon);
   if(spare>=left*0.4){a.action='Move';a.to=other;a.moveQty=Math.min(left,spare);a.oon=oon;a.orate=orate;a.recovered=a.moveQty*s.cost}
  }
  if(!a.action){if(d>=45){a.action='Vendor return';a.recovered=Math.round(value*0.5)}else{a.action='Write off';a.recovered=0}}
  out.push(a);
 }
 return out.sort((x,y)=>y.value-x.value);
}
if(typeof module!=='undefined')module.exports={analyze,SEED_LOTS,SKUS,DEPTS,INBOUND};
