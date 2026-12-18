// ---- Synthetic data (fictional) ----
const SITES=[
 {id:'DC-COL',name:'Columbus DC',type:'DC',city:'Columbus, OH'},
 {id:'DC-ALN',name:'Allentown DC',type:'DC',city:'Allentown, PA'},
 {id:'DC-CLT',name:'Charlotte DC',type:'DC',city:'Charlotte, NC'},
 {id:'H-HAL',name:'Halverson General Hospital',type:'Hospital',city:'Worcester, MA'},
 {id:'H-BRG',name:'St. Brigid Medical Center',type:'Hospital',city:'Providence, RI'},
 {id:'H-LKV',name:'Lakeview Regional',type:'Hospital',city:'Erie, PA'},
 {id:'H-HBP',name:'Harborpoint Surgery Center',type:'ASC',city:'Norfolk, VA'},
 {id:'H-SUM',name:'Summit Orthopedic ASC',type:'ASC',city:'Akron, OH'},
 {id:'H-NGT',name:'Northgate Community Hospital',type:'Hospital',city:'Albany, NY'},
 {id:'H-BAY',name:'Bayfront University Hospital',type:'Hospital',city:'Baltimore, MD'},
 {id:'H-CDR',name:'Cedar Ridge Medical Center',type:'Hospital',city:'Roanoke, VA'},
 {id:'H-WST',name:'Westfield Surgical Center',type:'ASC',city:'Hartford, CT'},
 {id:'H-PIN',name:'Pine Valley Hospital',type:'Hospital',city:'Asheville, NC'},
 {id:'H-EBK',name:'Eastbrook Medical Center',type:'Hospital',city:'Trenton, NJ'},
 {id:'H-RVR',name:'Riverbend Children’s Hospital',type:'Hospital',city:'Dayton, OH'}];
const SKUS=[
 {id:'BW-2201',name:'Antimicrobial foam dressing 10×10 cm',cost:14},
 {id:'BW-3105',name:'Silicone border dressing 15×15 cm',cost:11},
 {id:'BW-4410',name:'Negative-pressure wound kit, medium',cost:185},
 {id:'BW-5120',name:'Sterile surgical drape pack',cost:42},
 {id:'BW-6030',name:'Absorbable hemostat 5×7 cm',cost:96},
 {id:'BW-6045',name:'Collagen wound matrix 4×4 cm',cost:410},
 {id:'BW-7002',name:'Laparotomy sponge, X-ray detectable (5)',cost:9},
 {id:'BW-7150',name:'Skin stapler 35W',cost:28},
 {id:'BW-8020',name:'Chlorhexidine skin prep 26 mL',cost:6},
 {id:'BW-8230',name:'Surgical sealant 2 mL',cost:265},
 {id:'BW-9011',name:'Hydrocolloid dressing 10×10 cm',cost:7},
 {id:'BW-9200',name:'Alginate rope dressing',cost:19}];
SKUS.forEach((s,i)=>{const b='008500124'+String(i*10+1).padStart(4,'0');s.gtin=b+gtinCheck(b)});
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function buildData(SEED){
 const r=rng(SEED);const lots=[];const usage={};let n=0;
 for(const s of SITES){for(const k of SKUS){
  const dc=s.type==='DC';
  if(!dc&&r()<0.45)continue;
  const big=k.cost>150;
  const rate=dc?0:+((big?0.15+r()*0.6:1+r()*9)*(s.type==='ASC'?0.6:1)).toFixed(2);
  usage[s.id+'|'+k.id]=rate;
  const nl=dc?1+Math.floor(r()*2):1+Math.floor(r()*2);
  for(let i=0;i<nl;i++){
   const days=Math.round(dc?60+r()*500:15+r()*420);
   let qty=dc?Math.round((big?40:600)*(0.3+r())):Math.max(2,Math.round(rate*(25+r()*110)));
   if(!dc&&r()<0.22)qty=Math.round(qty*(1.8+r()*1.6)); // overstocked par
   const recv=Math.round(30+r()*240);
   lots.push({lot:'L'+(240000+Math.floor(r()*9000)+n*7),sku:k.id,site:s.id,qty,days,recv,src:SITES[Math.floor(r()*3)].id});n++;
  }}}
 return{lots,usage};
}
function analyze(D){
 const sku=id=>SKUS.find(x=>x.id===id),site=id=>SITES.find(x=>x.id===id);
 const rate=(s,k)=>D.usage[s+'|'+k]||0;
 // stock ahead in FEFO order at a site for sku, before a lot
 const out=[];
 for(const L of D.lots){
  const st=site(L.site),k=sku(L.sku);
  if(st.type==='DC'||L.days>120)continue;
  const ahead=D.lots.filter(o=>o.site===L.site&&o.sku===L.sku&&o!==L&&o.days<L.days).reduce((a,o)=>a+o.qty,0);
  const r_=rate(L.site,L.sku);
  const canUse=Math.max(0,r_*L.days-ahead);
  const left=Math.round(Math.max(0,L.qty-canUse));
  if(left<=0)continue;
  const value=left*k.cost;
  if(value<300)continue;
  const a={...L,rate:r_,ahead,left,value,usable:Math.round(Math.min(L.qty,canUse)),action:'',to:[],recovered:0};
  if(L.days>=65){
   const opts=SITES.filter(s=>s.type!=='DC'&&s.id!==L.site&&rate(s.id,L.sku)>0).map(s=>{
     const on=D.lots.filter(o=>o.site===s.id&&o.sku===L.sku&&o.days<=L.days).reduce((x,o)=>x+o.qty,0);
     return{site:s.id,rate:rate(s.id,L.sku),onhand:on,spare:Math.floor(rate(s.id,L.sku)*(L.days-5-15)-on)}}).filter(o=>o.spare>0).sort((x,y)=>y.spare-x.spare);
   let rem=left;for(const o of opts.slice(0,2)){if(rem<=0)break;const q=Math.min(rem,o.spare);a.to.push({...o,qty:q});rem-=q}
   const moved=left-rem;
   if(moved>=left*0.4){a.action='Transfer';a.recovered=moved*k.cost}
  }
  if(!a.action){
   if(L.days>=30){a.action='Discount';a.to=[];a.recovered=Math.round(value*0.6)}
   else{a.action='Write-off';a.recovered=0}
  }
  a.par=r_>0&&L.qty>r_*90;
  out.push(a);
 }
 return out.sort((x,y)=>y.value-x.value);
}
if(typeof module!=='undefined')module.exports={buildData,analyze,SITES,SKUS};
