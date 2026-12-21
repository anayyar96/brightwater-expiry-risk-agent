{
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SK=Object.fromEntries(SKUS.map(s=>[s.id,s])),GT=Object.fromEntries(SKUS.map(s=>[s.gtin,s])),DN=Object.fromEntries(DEPTS.map(d=>[d.id,d.name]));
const usd=n=>(n<0?'−':'')+'$'+Math.abs(Math.round(n)).toLocaleString('en-US');
const k=n=>n>=1e6?'$'+(n/1e6).toFixed(2)+'M':n>=1e4?'$'+Math.round(n/1e3)+'K':usd(n);
const T=new Date();T.setHours(0,0,0,0);const today=+T;
const dayms=864e5,daysTo=e=>Math.round((e-today)/dayms);
const fmtD=e=>new Date(e).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
const now=()=>new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
const YMD=e=>{const x=new Date(e);return String(x.getFullYear()).slice(2)+String(x.getMonth()+1).padStart(2,'0')+String(x.getDate()).padStart(2,'0')};
const toast=t=>{const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>e.classList.remove('on'),2600)};
$('#who').textContent='Supply chain · ED and IR · '+T.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});

// ---------- state ----------
const KEY='hg-state-v1';
function fresh(){return{day:today,lots:SEED_LOTS.map(([lot,dept,sku,qty,d])=>({lot,dept,sku,qty,exp:today+d*dayms,src:'Go-live shelf count'})),inbound:INBOUND.map(x=>({...x,exp:today+x.days*dayms,done:false})),events:[],approved:{}}}
let S;try{S=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){S=null}
if(!S||S.day!==today)S=fresh();
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
let db=null;
function log(ev){ev.at=Date.now();ev.t=now();S.events.unshift(ev);save();if(db){db.collection('events').add(ev).catch(()=>{})}}
let A=[];
const tier=d=>d<0?'bad':d<=30?'warn':'ok';
const tierText=d=>d<0?`Expired ${-d}d ago`:`${d} days`;

// ---------- render all ----------
function render(){A=analyze(S.lots,today);renderReceive();renderOnhand();renderAgent();renderFinance();renderActivity();renderSouts()}

// ---------- receive ----------
function renderReceive(){
 const po=S.inbound[0].po,n=S.inbound.length,done=S.inbound.filter(x=>x.done).length;
 $('#po-name').textContent=`${po} from ${VENDOR} · ${done} of ${n} lines scanned`;
 const sh=new Date(today-dayms).toLocaleDateString('en-US',{month:'short',day:'numeric'}),u=S.inbound.reduce((x,y)=>x+y.qty,0);
 $('#asn-sub').textContent=`Sent by ${VENDOR} when the order shipped.`;
 $('#asn-kv').innerHTML=`<span>ASN number</span><span>ASN-${esc(po.replace(/\D/g,'').slice(-6))}</span><span>Purchase order</span><span>${esc(po)}</span><span>Shipped</span><span>${sh}</span><span>Expected arrival</span><span>Today</span><span>Shipment</span><span>${n} lines, ${u} units</span><span>Status</span><span>${done===n?'<span class="flag ok">Fully received</span>':done?'<span class="flag warn">'+done+' of '+n+' lines received</span>':'<span class="flag none">Awaiting receipt</span>'}</span>`;
 $('#asn-lines tbody').innerHTML=S.inbound.map(x=>`<tr><td>${x.line}</td><td>${esc(SK[x.sku].name)}</td><td>${x.dept}</td><td class="n">${x.qty}</td></tr>`).join('');
 $('#inb tbody').innerHTML=S.inbound.map(x=>`<tr><td>${x.line}</td><td>${x.dept}</td><td>${esc(SK[x.sku].name)}</td><td class="n">${x.qty}</td><td>${x.done?esc(x.lot):'<span class="flag none">Not captured</span>'}</td><td>${x.done?fmtD(x.exp)+' <span class="flag '+tier(daysTo(x.exp))+'">'+daysTo(x.exp)+' days</span>':'<span class="flag none">Unknown</span>'}</td><td>${x.done?'<span class="flag ok">Yes, '+x.t+'</span>':'<span class="flag bad">No</span>'}</td></tr>`).join('');
}
function receive(raw){
 const p=parseGS1(raw),out=$('#rres');
 if(!p.gtin||!p.lot){out.innerHTML=`<div class="alert bad"><h3>Can’t read that label</h3><p style="margin:0">${esc(p.error||'Need a GS1 barcode with GTIN and lot.')}</p></div>`;return}
 const sku=GT[p.gtin];const line=S.inbound.find(x=>sku&&x.sku===sku.id&&x.lot===p.lot);
 if(!line){out.innerHTML=`<div class="alert warn"><h3>Not on today’s delivery</h3><p style="margin:0">${esc(sku?sku.name:'Unknown product')}, lot ${esc(p.lot)}. Check the packing slip.</p></div>`;return}
 if(line.done){out.innerHTML=`<div class="alert ok"><h3>Already received</h3><p style="margin:0">Line ${line.line}: ${esc(sku.name)}, lot ${esc(line.lot)} is on the ${line.dept} shelf.</p></div>`;return}
 const exp=p.expiry?p.expiry.getTime():line.exp,d=daysTo(exp);
 line.done=true;line.t=now();line.exp=exp;
 S.lots.push({lot:line.lot,dept:line.dept,sku:line.sku,qty:line.qty,exp,src:`Received on ${line.po} line ${line.line}`});
 const rate=sku.use[line.dept]||0,willUse=Math.min(line.qty,Math.floor(rate*Math.max(d,0)));
 const short=d<90&&willUse<line.qty;
 log({type:'Received',dept:line.dept,sku:line.sku,lot:line.lot,qty:line.qty,detail:`${line.po} line ${line.line}, expires ${fmtD(exp)}`});
 out.innerHTML=`<div class="alert ${short?'warn':'ok'}"><h3>${short?'Received, but short-dated':'Received to the '+line.dept+' shelf'}</h3>${kv([['Product',esc(sku.name)],['GTIN',esc(p.gtin)],['Lot',esc(line.lot)],['Expires',fmtD(exp)+` (${d} days)`],['Units',String(line.qty)],['Department',DN[line.dept]]])}${short?`<p style="margin:8px 0 0">${line.dept} uses about ${rate} a day, so only about ${willUse} of ${line.qty} will be used before expiry. Flag to ${VENDOR} for a longer-dated replacement.</p>`:''}</div>`;
 save();render();toast(`On-hand updated: +${line.qty} ${sku.name}`);
}
$('#recf').addEventListener('submit',e=>{e.preventDefault();receive($('#rsc').value);$('#rsc').value=''});

// ---------- on hand ----------
function renderOnhand(){
 $('#depts').innerHTML=DEPTS.map(D=>{
  const lots=S.lots.filter(l=>l.dept===D.id&&l.qty>0);
  const units=lots.reduce((a,l)=>a+l.qty,0),val=lots.reduce((a,l)=>a+l.qty*SK[l.sku].cost,0);
  const soon=lots.filter(l=>daysTo(l.exp)<=30).length;
  const bySku=SKUS.filter(s=>lots.some(l=>l.sku===s.id));
  return `<div class="card"><div class="dhead"><h2 style="margin:0">${esc(D.name)}</h2><span class="muted">${units.toLocaleString()} units · ${k(val)}</span></div>
  <p class="muted" style="margin:0 0 6px">${soon?`<span class="flag bad">${soon} lot${soon>1?'s':''} expired or expiring within 30 days</span>`:'<span class="flag ok">Nothing expiring within 30 days</span>'}</p>
  ${bySku.map(s=>{const ls=lots.filter(l=>l.sku===s.id).sort((a,b)=>a.exp-b.exp);const q=ls.reduce((a,l)=>a+l.qty,0);
   return `<div class="prod"><div class="top"><span>${esc(s.name)}</span><span>${q.toLocaleString()} on hand</span></div><div class="lots">${ls.map(l=>{const d=daysTo(l.exp);return `<span class="lotchip ${d<0?'bad':d<=30?'warn':''}">${esc(l.lot)} · ${l.qty} · ${d<0?'EXPIRED':d+' days'}</span>`}).join('')}</div></div>`}).join('')}</div>`}).join('');
}

// ---------- scan-out ----------
function kv(rows){return '<div class="kv">'+rows.map(([a,b])=>`<span>${esc(a)}</span><span>${b}</span>`).join('')+'</div>'}
function scanOut(raw){
 const p=parseGS1(raw),dept=$('#sdept').value,out=$('#sres');const n=Math.max(1,parseInt($('#sqty').value)||1);
 if(!p.gtin){out.innerHTML=`<div class="alert bad"><h3>Can’t read that barcode</h3><p style="margin:0">${esc(p.error||'')}</p></div>`;return}
 const sku=GT[p.gtin];if(!sku){out.innerHTML=`<div class="alert warn"><h3>Unknown product</h3><p style="margin:0">GTIN ${esc(p.gtin)} isn’t in the item master.</p></div>`;return}
 const L=S.lots.find(l=>l.dept===dept&&l.sku===sku.id&&l.lot===p.lot);
 const exp=L?L.exp:p.expiry?p.expiry.getTime():null,d=exp!=null?daysTo(exp):null;
 if(d!==null&&d<0){
  out.innerHTML=`<div class="alert bad"><h3>STOP: expired ${-d} days ago. Do not use.</h3>${kv([['Product',esc(sku.name)],['Lot',esc(p.lot||'')],['Expired',fmtD(exp)]])}<p style="margin:8px 0 0">Pull this lot from the shelf. ${L?`${L.qty} unit${L.qty>1?'s':''} of this lot are still recorded in ${dept}.`:''}</p><div class="row" style="margin-top:10px">${L?'<button class="pri" id="pull">Pull lot from shelf</button>':''}</div></div>`;
  log({type:'Blocked: expired',dept,sku:sku.id,lot:p.lot||'',qty:0,detail:'Nurse warned; item not used'});
  if(L)$('#pull').onclick=()=>{const q=L.qty;L.qty=0;log({type:'Pulled (waste)',dept,sku:sku.id,lot:L.lot,qty:q,detail:usd(q*sku.cost)+' written off'});save();render();out.innerHTML=`<div class="alert ok"><h3>Lot pulled</h3><p style="margin:0">${q} units of ${esc(L.lot)} recorded as waste. On-hand updated.</p></div>`};
  render();return}
 const older=S.lots.filter(l=>l.dept===dept&&l.sku===sku.id&&l.qty>0&&l.lot!==p.lot&&l.exp>=today&&exp!=null&&l.exp<exp).sort((a,b)=>a.exp-b.exp)[0];
 let cls='ok',head,msg='';
 if(older){cls='warn';head=`Use lot ${older.lot} first`;msg=`Another lot of this item on the ${dept} shelf expires sooner: ${older.lot}, in ${daysTo(older.exp)} days (${older.qty} on hand). Grab that one next time.`}
 if(d!==null&&d<=30){cls='warn';head=`Expires in ${d} day${d===1?'':'s'}`;msg=(older?msg+' ':'')+`OK to use today. Check the date before opening.`}
 if(!head)head='OK to use';
 const before=L?L.qty:null;if(L)L.qty=Math.max(0,L.qty-n);
 const totalNow=S.lots.filter(l=>l.dept===dept&&l.sku===sku.id).reduce((a,l)=>a+l.qty,0);
 out.innerHTML=`<div class="alert ${cls}"><h3>${esc(head)}</h3>${kv([['Product',esc(sku.name)],['Lot',esc(p.lot||'not on label')],['Expires',exp!=null?fmtD(exp)+` (${d} days)`:'not on label'],['On hand, this lot',L?`${before} → ${L.qty}`:'<span class="flag bad">Lot never recorded at receipt</span>'],['On hand, all lots in '+dept,String(totalNow)]])}${msg?`<p style="margin:8px 0 0">${esc(msg)}</p>`:''}</div>`;
 log({type:'Scanned out',dept,sku:sku.id,lot:p.lot||'',qty:n,detail:cls==='ok'?'OK':head});
 save();render();
}
$('#scanf').addEventListener('submit',e=>{e.preventDefault();scanOut($('#ssc').value);$('#ssc').value='';$('#ssc').focus()});
function renderSouts(){const xs=S.events.filter(e=>e.type==='Scanned out'||e.type==='Blocked: expired').slice(0,20);
 $('#souts tbody').innerHTML=xs.map(e=>`<tr><td>${esc(e.t)}</td><td>${esc(e.dept)}</td><td>${esc(SK[e.sku].name)}</td><td>${esc(e.lot)}</td><td><span class="flag ${e.type==='Blocked: expired'?'bad':e.detail==='OK'?'ok':'warn'}">${esc(e.type==='Blocked: expired'?'Blocked, expired':e.detail)}</span></td></tr>`).join('');
 $('#souts-empty').hidden=xs.length>0}

// ---------- labels and photo ----------
let libs=null;
const loadJs=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=no;document.head.appendChild(s)});
function ensureLibs(){if(!libs)libs=Promise.allSettled([loadJs('https://unpkg.com/bwip-js@4.5.1/dist/bwip-js-min.js'),loadJs('https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js')]).then(drawLabels);return libs}
function labelSet(){
 const r=S.inbound.map(x=>({dept:x.dept,sku:x.sku,lot:x.lot,exp:x.exp,tag:`PO line ${x.line} · ${x.dept}`}));
 const pick=id=>S.lots.find(l=>l.lot===id);
 const s=[['L250122','Near expiry'],['L250101','Older lot on shelf'],['L249990','Expired'],['L250141','Normal']].map(([id,tag])=>{const l=pick(id);return l&&{dept:l.dept,sku:l.sku,lot:l.lot,exp:l.exp,tag:tag+' · '+l.dept}}).filter(Boolean);
 return{r,s};
}
function drawLabels(){
 const {r,s}=labelSet();
 const html=(L,p)=>L.map((l,i)=>`<div class="label"><b>${esc(SK[l.sku].name)}</b><canvas id="${p}${i}" aria-label="GS1 DataMatrix for lot ${esc(l.lot)}"></canvas><span class="hr">${esc(gs1String(SK[l.sku].gtin,YMD(l.exp),l.lot))}</span><span style="font-size:13px">${esc(l.tag)}</span><button type="button" data-i="${i}">Simulate scan</button></div>`).join('');
 $('#rlabels').innerHTML=html(r,'rl');$('#slabels').innerHTML=html(s,'sl');
 const draw=(L,p)=>L.forEach((l,i)=>{try{if(window.bwipjs)bwipjs.toCanvas(p+i,{bcid:'gs1datamatrix',text:gs1String(SK[l.sku].gtin,YMD(l.exp),l.lot),scale:3,padding:2})}catch(e){}});
 draw(r,'rl');draw(s,'sl');
 const raw=l=>']d201'+SK[l.sku].gtin+'17'+YMD(l.exp)+'10'+l.lot;
 $('#rlabels').onclick=e=>{const b=e.target.closest('button[data-i]');if(b){receive(raw(r[+b.dataset.i]));window.scrollTo({top:0,behavior:'smooth'})}};
 $('#slabels').onclick=e=>{const b=e.target.closest('button[data-i]');if(b){const l=s[+b.dataset.i];$('#sdept').value=l.dept;$('#sqty').value=1;scanOut(raw(l));window.scrollTo({top:0,behavior:'smooth'})}};
}
function photo(inp,st,fn){inp.addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;st.textContent='Reading the label…';
 try{await ensureLibs();if(!window.ZXing)throw 0;const h=new Map();h.set(ZXing.DecodeHintType.POSSIBLE_FORMATS,[ZXing.BarcodeFormat.DATA_MATRIX,ZXing.BarcodeFormat.CODE_128,ZXing.BarcodeFormat.QR_CODE]);h.set(ZXing.DecodeHintType.TRY_HARDER,true);
  const url=URL.createObjectURL(f);const r=await new ZXing.BrowserMultiFormatReader(h).decodeFromImageUrl(url);URL.revokeObjectURL(url);st.textContent='Barcode read';fn(r.getText())}
 catch(err){st.textContent='No barcode found in that photo. Try closer, flatter and well lit.'}e.target.value=''})}
photo($('#rphoto'),$('#rph-st'),receive);photo($('#sphoto'),$('#sph-st'),scanOut);
$('#rsc').placeholder='Scan the label as you shelve it, e.g. '+gs1String(SKUS[0].gtin,'270715','L250301');

// ---------- agent ----------
let sample=null,filter='All',range=null;const RNG=[[-999,-1,'Expired'],[0,30,'0–30 days'],[31,60,'31–60 days'],[61,90,'61–90 days'],[91,120,'91–120 days']];
const other=d=>d==='ED'?'IR':'ED';
function recText(a){const s=SK[a.sku];
 if(a.action==='Pull now')return `Expired ${-a.days} days ago and still on the ${a.dept} shelf. Pull it now so it can’t reach a patient.`;
 if(a.action==='Move')return `Move ${a.moveQty} units to ${DN[a.to]}, which uses about ${a.orate} a day and has ${a.oon} on hand that expire sooner. They’ll be used before they expire.`+(a.moveQty<a.left?` The other ${a.left-a.moveQty} units will still expire.`:'');
 if(a.action==='Vendor return')return `Neither department will use ${a.left} units in ${a.days} days. Return them to ${VENDOR} while there’s still shelf life left.`;
 return `Only ${a.days} days left: too late to move or return. Remove the ${a.left} units that won’t be used from inventory and record the write-off.`}
function lotFacts(a){const s=SK[a.sku];return{lot:a.lot,product:s.name,unit_cost:s.cost,department:DN[a.dept],units_on_shelf:a.qty,expires:fmtD(a.exp),days_to_expiry:a.days,usage_per_day_in_this_department:a.rate,older_units_used_first:a.ahead,units_this_department_will_use:a.usable,units_projected_to_expire:a.left,value_at_risk:a.value,recommended_action:a.action,recommendation:recText(a),approved:!!S.approved[a.lot]}}
function renderAgent(){
 const tot=A.reduce((x,a)=>x+a.value,0);
 $('#k-lots').textContent=A.length;$('#k-val').textContent=k(tot);$('#k-rec').textContent=Object.keys(S.approved).length;
 const ex=A.filter(a=>a.action==='Pull now').length;$('#k-exp').textContent=ex;$('#k-exp').parentElement.className='kpi '+(ex?'bad':'good');
 const W=RNG.map(([lo,hi,l])=>{const xs=A.filter(a=>a.days>=lo&&a.days<=hi);return{l,v:xs.reduce((x,a)=>x+a.value,0),g:0}});
 const mx=Math.max(...W.map(w=>w.v),1);
 $('#bars').innerHTML=W.map((w,i)=>`<div class="bar${i===0?' hot exp':i===1?' hot':''}${range===i?' sel':''}${range!=null&&range!==i?' dim':''}" role="button" tabindex="0" aria-pressed="${range===i}" data-r="${i}" title="Show only lots expiring in ${w.l}"><span>${w.l}</span><div class="t" style="width:${(w.v/mx*100).toFixed(1)}%"><div class="g" style="width:${(w.g/(w.v||1)*100).toFixed(1)}%"></div><div class="f" style="flex:1"></div></div><span class="n" style="text-align:right">${k(w.v-w.g)}</span></div>`).join('');
 const acts=['All','Move','Vendor return','Write off','Pull now'];
 $('#chips').innerHTML=acts.map(x=>`<button aria-pressed="${x===filter}" data-f="${x}">${x} (${x==='All'?A.length:A.filter(a=>a.action===x).length})</button>`).join('');
 const lab=a=>a.action==='Move'?'Move to '+a.to:a.action;
 const cls=a=>a.action==='Move'?'Transfer':a.action==='Vendor return'?'Discount':'Write-off';
 $('#rngnote').style.display=range==null?'none':'';$('#rngtxt').textContent=range==null?'':(range===0?'Showing expired lots still on a shelf.':'Showing lots expiring in '+RNG[range][2]+'.');
 $('#tbl tbody').innerHTML=A.filter(a=>(filter==='All'||a.action===filter)&&(range==null||(a.days>=RNG[range][0]&&a.days<=RNG[range][1]))).map(a=>`<tr class="click" tabindex="0" data-lot="${esc(a.lot)}"><td>${esc(a.lot)}</td><td>${esc(SK[a.sku].name)}</td><td>${a.dept}</td><td class="n"><span class="days ${a.days<=30?'hot':''}">${a.days<0?'Expired':a.days}</span></td><td class="n">${a.left}</td><td class="n">${usd(a.value)}</td><td>${S.approved[a.lot]?'<span class="act Approved">Approved</span> ':''}<span class="act ${cls(a)}">${esc(lab(a))}</span></td></tr>`).join('');
}
$('#chips').addEventListener('click',e=>{const b=e.target.closest('button');if(b){filter=b.dataset.f;renderAgent()}});
const pickRange=e=>{const b=e.target.closest('.bar');if(!b)return;const i=+b.dataset.r;range=range===i?null:i;renderAgent();if(range!=null)$('#tbl').scrollIntoView({behavior:'smooth',block:'nearest'})};
$('#bars').addEventListener('click',pickRange);$('#bars').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pickRange(e)}});
$('#rngclr').addEventListener('click',()=>{range=null;renderAgent()});
$('#tbl').addEventListener('click',e=>{const r=e.target.closest('tr[data-lot]');if(r)openLot(r.dataset.lot)});
$('#tbl').addEventListener('keydown',e=>{const r=e.target.closest('tr[data-lot]');if(r&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openLot(r.dataset.lot)}});
function briefData(){const tot=A.reduce((x,a)=>x+a.value,0);
 return{departments:['Emergency Department','Interventional Radiology'],lots_at_risk:A.length,value_at_risk:Math.round(tot),expired_lots_still_on_shelf:A.filter(a=>a.action==='Pull now').map(a=>({lot:a.lot,product:SK[a.sku].name,department:a.dept,units:a.qty})),value_at_risk_by_department:DEPTS.map(d=>({department:d.name,value:Math.round(A.filter(a=>a.dept===d.id).reduce((x,a)=>x+a.value,0))})),counts:Object.fromEntries(['Move','Vendor return','Write off','Pull now'].map(x=>[x,A.filter(a=>a.action===x).length])),top_actions:A.filter(a=>a.action!=='Pull now').slice(0,5).map(lotFacts),annual_expired_supply_writeoffs_hospital_wide:3100000}}
function fallbackBrief(){const b=briefData(),t=A.find(a=>a.action!=='Pull now');const ex=b.expired_lots_still_on_shelf;
 return `${b.lots_at_risk} lots in ED and IR worth ${usd(b.value_at_risk)} will expire on the shelf in the next 120 days at today’s usage.${ex.length?`\n\nFirst, pull ${ex.map(e=>e.lot+' ('+e.product+', '+e.department+')').join(', ')}: already expired and still on the shelf.`:''}\n\nBiggest item: lot ${t.lot}, ${SK[t.sku].name} in ${t.dept}. ${recText(t)}`}
let briefSig='';const sig=()=>A.map(a=>a.lot+':'+a.left).join(',');
async function brief(){const el=$('#brief');briefSig=sig();
 if(!sample){el.textContent=fallbackBrief();return}
 el.innerHTML='<span class="dot"></span> Reviewing '+S.lots.filter(l=>l.qty>0).length+' lots in ED and IR…';
 const prompt=`You are the Expiry Agent for Halverson General Hospital's supply chain team. It watches lot-level on-hand in the Emergency Department (ED) and Interventional Radiology (IR), built from put-away scans and nurse scan-outs.\nWrite this morning's briefing for the supply chain manager, in plain text (no markdown, no asterisks, no headings), at most 120 words, in 3 short paragraphs:\n1) The headline: lots and dollars that will expire on the shelf in the next 120 days.\n2) Anything expired still on a shelf (pull it now), then the two or three actions to approve first, by value: lot, product, department, and the one-line reason.\n3) One pattern worth fixing (for example a department stocking far more of an item than it uses).\nUse only these numbers; do not invent any. Write dollars like $12,400. No patient information.\nDATA:\n${JSON.stringify(briefData())}`;
 try{await sample(prompt,{onText:({text})=>{el.textContent=text}})}
 catch(e){el.textContent=fallbackBrief();if(e&&e.code==='not_granted'){sample=null;$('#noai').style.display='block'}}}
$('#regen').addEventListener('click',brief);

// ---------- drawer ----------
let cur=null,ctl=null;
const noteLabel=a=>a.action==='Move'?`Draft note to the ${DN[a.to]} charge nurse`:a.action==='Vendor return'?`Draft return request to ${VENDOR}`:`Draft note to the ${DN[a.dept]} charge nurse`;
function fallbackNote(a){const s=SK[a.sku];
 if(a.action==='Move')return `Hi, we’re moving ${a.moveQty} units of ${s.name} (lot ${a.lot}, expires ${fmtD(a.exp)}) from ${DN[a.dept]} to your supply room today. Based on your usage they’ll be used well before expiry. Please use these before newer stock. Thanks, Supply Chain`;
 if(a.action==='Vendor return')return `Hello ${VENDOR}, Halverson General would like to return ${a.left} units of ${s.name}, lot ${a.lot}, expiring ${fmtD(a.exp)}, for credit under our returns agreement. Can you send a return authorization? Thanks, Halverson Supply Chain`;
 if(a.action==='Pull now')return `Hi, lot ${a.lot} of ${s.name} in ${DN[a.dept]} expired on ${fmtD(a.exp)}. Supply chain is pulling the remaining ${a.qty} units today. Please check any opened stock. Thanks, Supply Chain`;
 return `Hi, lot ${a.lot} of ${s.name} expires on ${fmtD(a.exp)} and won’t all be used in time. Supply chain is removing ${a.left} units from the shelf and from inventory today; the rest stay for use. Thanks, Supply Chain`}
async function openLot(id){const a=A.find(x=>x.lot===id);if(!a)return;cur=a;const s=SK[a.sku];
 $('#d-sub').textContent=`Lot ${a.lot} · ${DN[a.dept]}`;$('#d-title').textContent=s.name;
 $('#d-facts').innerHTML=[[a.days<0?'Expired':a.days+' days',a.days<0?'expired '+fmtD(a.exp):'left, expires '+fmtD(a.exp)],[a.qty.toLocaleString(),'units on the shelf'],[a.rate+' / day',`used in ${a.dept} (from scan-outs)`],[a.left.toLocaleString(),'units will expire unused'],[usd(a.value),'value at risk'],[a.usable.toLocaleString(),`units ${a.dept} will use in time`]].map(([b,t])=>`<div><b>${b}</b><span>${t}</span></div>`).join('');
 $('#d-math').innerHTML=a.days<0?`<div><span>Expired on</span><span>${fmtD(a.exp)}</span></div><div class="tot"><span>${a.qty} units × ${usd(s.cost)}</span><span>${usd(a.value)}</span></div>`:`<div><span>Usage ${a.rate}/day × ${a.days} days</span><span>${Math.round(a.rate*a.days).toLocaleString()} units</span></div><div><span>Older lots of this item used first</span><span>− ${a.ahead.toLocaleString()} units</span></div><div><span>Units of this lot ${a.dept} will use</span><span>${a.usable} of ${a.qty}</span></div><div class="tot"><span>Projected to expire × ${usd(s.cost)}</span><span>${usd(a.value)}</span></div>`;
 const cls=a.action==='Move'?'Transfer':a.action==='Vendor return'?'Discount':'Write-off';
 $('#d-rec').innerHTML=`<p style="margin:0 0 6px"><span class="act ${cls}">${esc(a.action==='Move'?'Move to '+a.to:a.action)}</span></p><p style="margin:0">${esc(recText(a))}</p>`;
 $('#d-notel').textContent=noteLabel(a);
 const done=S.approved[a.lot];$('#d-ok').disabled=!!done;$('#d-st').textContent=done?'Approved '+done.at:'';
 $('#drawer').classList.add('open');$('#drawer').setAttribute('aria-hidden','false');$('#shade').classList.add('open');$('#d-close').focus();
 const why=$('#d-why'),note=$('#d-note');
 if(done){why.textContent=done.why||'';note.value=done.note||'';return}
 if(!sample){why.textContent='Rule-based: '+recText(a);note.value=fallbackNote(a);return}
 why.innerHTML='<span class="dot"></span> Thinking it through…';note.value='';
 if(ctl)ctl.abort();ctl=new AbortController();
 const prompt=`You are the Expiry Agent for Halverson General Hospital's supply chain team (Emergency Department and Interventional Radiology). A supply chain manager opened this lot. Using ONLY the facts below (do not invent numbers), return JSON with two string fields:\n"reasoning": 2 to 4 plain sentences: why this lot is at risk, why the recommended action beats the alternatives (move to the other department, return to vendor, remove from inventory and write off), and any stocking pattern behind it.\n"note": the ${noteLabel(a).replace('Draft ','')}, under 90 words, friendly and specific (lot, product, units, expiry date), signed "Halverson Supply Chain". No patient information.\nFACTS:\n${JSON.stringify(lotFacts(a))}${a.action==='Move'?'\nOTHER DEPARTMENT: '+JSON.stringify({department:DN[a.to],uses_per_day:a.orate,units_on_hand_expiring_sooner:a.oon,units_to_move:a.moveQty}):''}`;
 try{const r=await sample.json(prompt,{signal:ctl.signal});if(cur!==a)return;why.textContent=String(r&&r.reasoning||'');note.value=String(r&&r.note||fallbackNote(a))}
 catch(e){if(e&&e.name==='AbortError')return;if(cur===a){why.textContent='Rule-based: '+recText(a);note.value=fallbackNote(a)}}}
function closeLot(){$('#drawer').classList.remove('open');$('#drawer').setAttribute('aria-hidden','true');$('#shade').classList.remove('open');if(ctl)ctl.abort();cur=null}
$('#d-close').addEventListener('click',closeLot);$('#shade').addEventListener('click',closeLot);$('#d-no').addEventListener('click',closeLot);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&cur)closeLot()});
$('#d-ok').addEventListener('click',()=>{const a=cur;if(!a)return;const s=SK[a.sku];
 S.approved[a.lot]={at:now(),note:$('#d-note').value,why:$('#d-why').textContent,action:a.action,avoided:0};const before=A.reduce((x,y)=>x+y.value,0);
 const L=S.lots.find(l=>l.lot===a.lot&&l.dept===a.dept);
 if(a.action==='Move'&&L){L.qty-=a.moveQty;S.lots.push({lot:a.lot,dept:a.to,sku:a.sku,qty:a.moveQty,exp:a.exp,src:`Moved from ${a.dept}`});log({type:'Moved',dept:a.dept+'→'+a.to,sku:a.sku,lot:a.lot,qty:a.moveQty,detail:'Approved'})}
 else if(a.action==='Vendor return'&&L){L.qty-=a.left;log({type:'Vendor return',dept:a.dept,sku:a.sku,lot:a.lot,qty:a.left,detail:'Approved'})}
 else if(a.action==='Pull now'&&L){const q=L.qty;L.qty=0;log({type:'Pulled (waste)',dept:a.dept,sku:a.sku,lot:a.lot,qty:q,detail:usd(q*s.cost)+' written off'})}
 else if(L){L.qty-=a.left;log({type:'Removed from inventory',dept:a.dept,sku:a.sku,lot:a.lot,qty:a.left,detail:usd(a.value)+' written off'})}
 if(a.action==='Move'||a.action==='Vendor return'){const after=analyze(S.lots,today).reduce((x,y)=>x+y.value,0);S.approved[a.lot].avoided=Math.max(0,Math.round(before-after))}
 // keep the approved row's numbers for the finance view
 save();toast(`Approved for lot ${a.lot}`);closeLot();render()});

// ---------- finance ----------
function renderFinance(){
 const tot=A.reduce((x,a)=>x+a.value,0);if(S.start==null||tot>S.start){S.start=tot;save()}
 const ex=A.filter(a=>a.action==='Pull now').length,ap=Object.keys(S.approved).length,drop=S.start-tot;
 $('#cfo-head').textContent=`${k(tot)} of ED and IR supplies will expire on the shelf in the next 120 days`+(drop>0?`, down from ${k(S.start)} earlier today`:'');
 $('#cfo-kpis').innerHTML=[['risk',k(tot),'projected to expire on the shelf'],['risk',String(A.length),'lots won’t be used in time'],['saved',k(Object.values(S.approved).reduce((x,v)=>x+(v.avoided||0),0)),'cost avoided by actions taken today'],['good',String(ap),'actions approved today']].map(([c,v,l])=>`<div class="kpi ${c}"><div class="v">${v}</div><div class="l">${l}</div></div>`).join('');
 const W=[[-999,30],[31,60],[61,90],[91,120]].map(([lo,hi],i)=>{const v=A.filter(a=>a.days>=lo&&a.days<=hi).reduce((x,a)=>x+a.value,0);const d=new Date(today+hi*dayms);return{v,m:(i?'By ':'Now to ')+d.toLocaleDateString('en-US',{month:'short',day:'numeric'})}});
 const mx=Math.max(...W.map(w=>w.v),1);
 $('#cfo-cols').innerHTML=W.map(w=>`<div class="col"><div class="v">${k(w.v)}</div><div class="stk" style="height:${(w.v/mx*170).toFixed(0)}px;background:var(--amber)" role="img" aria-label="${k(w.v)} at risk"></div><div class="m">${esc(w.m)}</div></div>`).join('');
 const bd=DEPTS.map(d=>({d,v:A.filter(a=>a.dept===d.id).reduce((x,a)=>x+a.value,0)})),dmx=Math.max(...bd.map(b=>b.v),1);
 $('#cfo-dept').innerHTML=bd.map(b=>`<div class="srow"><span>${esc(b.d.name)}</span><div class="t" style="width:${(b.v/dmx*100).toFixed(1)}%"><div class="f" style="flex:1"></div></div><span class="n" style="text-align:right">${k(b.v)}</span></div>`).join('');
 $('#cfo-note').textContent=`Hospital-wide, expired supplies cost Halverson about $3.1M a year. ED and IR are the pilot: the same capture and agent extend to every department.`;
 const bp={};A.forEach(a=>{const s=bp[a.sku]||(bp[a.sku]={n:0,v:0,u:0});s.n++;s.v+=a.value;s.u+=a.left});
 $('#cfo-prod tbody').innerHTML=Object.entries(bp).sort((x,y)=>y[1].v-x[1].v).slice(0,6).map(([id,s])=>`<tr><td>${esc(SK[id].name)}</td><td class="n">${s.n}</td><td class="n">${s.u.toLocaleString()}</td><td class="n">${usd(s.v)}</td></tr>`).join('');}

// ---------- activity ----------
function renderActivity(){$('#evs tbody').innerHTML=S.events.slice(0,60).map(e=>`<tr><td>${esc(e.t)}</td><td>${esc(e.type)}</td><td>${esc(e.dept)}</td><td>${esc(SK[e.sku]?SK[e.sku].name:e.sku)}</td><td>${esc(e.lot)}</td><td class="n">${e.qty}</td><td>${esc(e.detail||'')}</td></tr>`).join('');$('#evs-empty').hidden=S.events.length>0}
$('#tracef').addEventListener('submit',e=>{e.preventDefault();const q=$('#tq').value.trim().toUpperCase();const ls=S.lots.filter(l=>l.lot===q);const out=$('#trace');
 if(!ls.length){out.textContent='No lot found with that number.';return}
 const ev=S.events.filter(x=>x.lot===q);
 out.innerHTML=`<p style="margin:0 0 6px"><b>${esc(SK[ls[0].sku].name)}</b>, expires ${fmtD(ls[0].exp)}</p>`+ls.map(l=>`<p style="margin:0">${esc(DN[l.dept])}: ${l.qty} on hand (${esc(l.src)})</p>`).join('')+(ev.length?`<p style="margin:6px 0 0">${ev.length} event${ev.length>1?'s':''} today: ${ev.map(x=>esc(x.type)+' '+x.qty).join(', ')}</p>`:'')});
$('#reset').addEventListener('click',()=>{S=fresh();save();render();$('#rres').innerHTML='';$('#sres').innerHTML='';toast('Demo reset');brief()});

// ---------- ask ----------
const SUG=['What’s expired on a shelf right now?','What happens if we do nothing?','Where is the collagen wound matrix and when does it expire?','Which department overstocks the most?'];
$('#sugg').innerHTML=SUG.map(s=>`<button type="button">${esc(s)}</button>`).join('');
$('#sugg').addEventListener('click',e=>{const b=e.target.closest('button');if(b){$('#q').value=b.textContent;ask()}});
const findSku=n=>n?SKUS.find(s=>s.id.toLowerCase()===String(n).toLowerCase()||s.name.toLowerCase().includes(String(n).toLowerCase())):null;
const findDept=n=>{if(!n)return null;const x=String(n).toLowerCase();return DEPTS.find(d=>d.id.toLowerCase()===x||d.name.toLowerCase().includes(x)||(x.includes('emerg')&&d.id==='ED')||(x.includes('radio')&&d.id==='IR'))};
const TOOLS=[
 {name:'search_at_risk_lots',description:'Lots in ED or IR projected to expire before they are used (within 120 days), or already expired on a shelf. Optional filters: department (ED, IR or name), product (name or SKU, partial ok), max_days, action (Move, Vendor return, Write off, Pull now).',inputSchema:{type:'object',properties:{department:{type:'string'},product:{type:'string'},max_days:{type:'number'},action:{type:'string'}}},
  execute:i=>{const d=findDept(i.department),p=findSku(i.product);if(i.department&&!d)return{error:'No department matches '+i.department};if(i.product&&!p)return{error:'No product matches '+i.product};
   const r=A.filter(a=>(!d||a.dept===d.id)&&(!p||a.sku===p.id)&&(i.max_days==null||a.days<=i.max_days)&&(!i.action||a.action.toLowerCase()===String(i.action).toLowerCase()));
   return{count:r.length,total_value_at_risk:Math.round(r.reduce((x,a)=>x+a.value,0)),lots:r.slice(0,12).map(a=>({lot:a.lot,product:SK[a.sku].name,department:a.dept,days_left:a.days,units_expiring:a.left,value_at_risk:a.value,action:a.action,approved:!!S.approved[a.lot]}))}}},
 {name:'get_lot',description:'Full facts, math and recommendation for one lot number.',inputSchema:{type:'object',properties:{lot:{type:'string'}},required:['lot']},
  execute:i=>{const id=String(i.lot).toUpperCase();const a=A.find(x=>x.lot===id);if(a)return lotFacts(a);const ls=S.lots.filter(x=>x.lot===id);if(ls.length)return{lot:id,product:SK[ls[0].sku].name,locations:ls.map(l=>({department:DN[l.dept],units:l.qty})),expires:fmtD(ls[0].exp),days_to_expiry:daysTo(ls[0].exp),at_risk:false};return{error:'Lot not found'}}},
 {name:'on_hand',description:'Current on-hand by lot, from put-away scans and nurse scan-outs. Optional department and product filters.',inputSchema:{type:'object',properties:{department:{type:'string'},product:{type:'string'}}},
  execute:i=>{const d=findDept(i.department),p=findSku(i.product);return{lots:S.lots.filter(l=>l.qty>0&&(!d||l.dept===d.id)&&(!p||l.sku===p.id)).sort((a,b)=>a.exp-b.exp).slice(0,25).map(l=>({lot:l.lot,product:SK[l.sku].name,department:l.dept,units:l.qty,expires:fmtD(l.exp),days_to_expiry:daysTo(l.exp),usage_per_day:SK[l.sku].use[l.dept]}))}}},
 {name:'summary',description:'Totals for ED and IR: on-hand value, lots and value at risk, approved so far, and counts by action.',inputSchema:{type:'object',properties:{}},
  execute:()=>({...briefData(),top_actions:undefined,on_hand_value:Object.fromEntries(DEPTS.map(d=>[d.id,Math.round(S.lots.filter(l=>l.dept===d.id).reduce((x,l)=>x+l.qty*SK[l.sku].cost,0))])),approved_actions:Object.keys(S.approved).length})}];
const SYS=`You are the Expiry Agent for Halverson General Hospital's supply chain team. You watch lot-level on-hand in the Emergency Department (ED) and Interventional Radiology (IR), built from GS1 scans at put-away and nurse scan-outs at the point of use. Your job is to stop supplies expiring on the shelf. Use the tools to look up facts before answering; never invent numbers, lots or departments. You cannot approve or move stock: recommend, and tell the user to approve on the Dashboard tab. Answer in plain text (no markdown, no asterisks), takeaway first, under 120 words. Dollars like $12,400. No patient information. Today is ${T.toDateString()}.`;
function bubble(c,t){const d=document.createElement('div');d.className='msg '+c;d.textContent=t;$('#chat').appendChild(d);d.scrollIntoView({block:'nearest'});return d}
const hist=[];let busy=false;
async function ask(){const q=$('#q').value.trim();if(!q||busy)return;$('#q').value='';bubble('u',q);
 if(!sample){bubble('a','Claude isn’t connected in this view. Open the app on claude.ai and allow it to use Claude.');return}
 busy=true;$('#send').disabled=true;hist.push({role:'user',content:q});
 const msgs=hist.map((m,i)=>i===0?{role:'user',content:SYS+'\n\nUser: '+m.content}:m);
 const out=bubble('a','');out.innerHTML='<span class="dot"></span>';
 const tools=TOOLS.map(t=>({...t,execute:async inp=>{bubble('t','Looking up: '+t.name.replace(/_/g,' ')+(inp&&Object.keys(inp).length?' '+JSON.stringify(inp):''));return t.execute(inp||{})}}));
 try{const r=await sample(msgs,{tools,cache:false,onText:({text})=>{out.textContent=text}});out.textContent=r.text;hist.push({role:'assistant',content:r.text})}
 catch(e){out.textContent=e&&e.code==='rate_limited'?'Claude is busy. Try again in a moment.':'Something went wrong asking Claude.';hist.pop()}
 busy=false;$('#send').disabled=false}
$('#askf').addEventListener('submit',e=>{e.preventDefault();ask()});

// ---------- tabs ----------
const VIEWS=['agent','receive','scan','onhand','ask','finance','activity'];
document.querySelector('nav').addEventListener('click',e=>{const b=e.target.closest('button[data-v]');if(!b)return;
 for(const t of document.querySelectorAll('nav button'))t.setAttribute('aria-selected',t===b);
 for(const v of VIEWS)$('#v-'+v).hidden=v!==b.dataset.v;
 if(b.dataset.v==='ask')$('#q').focus();if(b.dataset.v==='agent'&&sig()!==briefSig)brief();if(b.dataset.v==='receive')$('#rsc').focus();if(b.dataset.v==='scan')$('#ssc').focus()});

// ---------- boot ----------
render();drawLabels();ensureLibs();
$('#brief').textContent='Connecting to Claude…';
const fb=setTimeout(()=>{if(!sample)$('#brief').textContent=fallbackBrief()},8000);
const use=n=>window.claude&&window.claude.use?window.claude.use(n):Promise.resolve(null);
use('sample').then(s=>{sample=s;clearTimeout(fb);if(!s){$('#noai').style.display='block';document.querySelectorAll('.badge').forEach(b=>{if(/Claude/.test(b.textContent))b.textContent='Rule-based (Claude offline)'})}brief()}).catch(()=>{clearTimeout(fb);$('#noai').style.display='block';$('#brief').textContent=fallbackBrief()});
use('db').then(x=>{db=x;$('#dbst').textContent=db?'Saved to database':'Kept on this device'}).catch(()=>{$('#dbst').textContent='Kept on this device'});
}
