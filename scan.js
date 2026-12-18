$('#sc').placeholder='Scan or type, e.g. '+gs1String(SKUS[4].gtin,'270331','L241062');
const GT=Object.fromEntries(SKUS.map(s=>[s.gtin,s]));
const sel=$('#site');sel.innerHTML=SITES.filter(s=>s.type!=='DC').map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')+SITES.filter(s=>s.type==='DC').map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('');
const YMD=d=>{const x=new Date(today);x.setDate(x.getDate()+d);return String(x.getFullYear()).slice(2)+String(x.getMonth()+1).padStart(2,'0')+String(x.getDate()).padStart(2,'0')};
let db=null,scans=[],libs=null;
const loadJs=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=no;document.head.appendChild(s)});
function scanShown(){$('#sc').focus();if(!libs){libs=Promise.allSettled([loadJs('https://unpkg.com/bwip-js@4.5.1/dist/bwip-js-min.js'),loadJs('https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js')]).then(()=>drawLabels())}}
// sample labels: a transfer lot, a discount lot, a healthy lot, an expired lot
function sampleLots(){
 const t=A.find(a=>a.action==='Transfer'),d=A.find(a=>a.action==='Discount');
 const ok=D.lots.find(l=>ST[l.site].type!=='DC'&&l.days>200&&!A.find(a=>a.lot===l.lot));
 const L=[t,d,ok].filter(Boolean).map(l=>({lot:l.lot,sku:l.sku,site:l.site,exp:YMD(l.days),tag:A.find(a=>a.lot===l.lot)?'At risk':'Healthy'}));
 L.push({lot:'L239977',sku:'BW-8230',site:'H-HAL',exp:YMD(-6),tag:'Expired'});
 return L;
}
function drawLabels(){
 const L=sampleLots();
 $('#labels').innerHTML=L.map((l,i)=>`<div class="label"><b>${esc(SK[l.sku].name)}</b><canvas id="lb${i}" aria-label="GS1 DataMatrix for lot ${esc(l.lot)}"></canvas><span class="hr">${esc(gs1String(SK[l.sku].gtin,l.exp,l.lot))}</span><span style="font-size:13px">${esc(l.tag)} · ${esc(ST[l.site].name)}</span><button type="button" data-i="${i}">Simulate scan</button></div>`).join('');
 L.forEach((l,i)=>{try{if(window.bwipjs)bwipjs.toCanvas('lb'+i,{bcid:'gs1datamatrix',text:gs1String(SK[l.sku].gtin,l.exp,l.lot),scale:3,padding:2})}catch(e){}});
 $('#labels').onclick=e=>{const b=e.target.closest('button[data-i]');if(!b)return;const l=L[+b.dataset.i];sel.value=l.site;const raw=']d201'+SK[l.sku].gtin+'17'+l.exp+'10'+l.lot;$('#sc').value=raw.replace(/^\]d2/,'');handle(raw);window.scrollTo({top:0,behavior:'smooth'})};
}
function kv(rows){return '<div class="kv">'+rows.map(([k,v])=>`<span>${esc(k)}</span><span>${v}</span>`).join('')+'</div>'}
function handle(raw){
 const p=parseGS1(raw),res=$('#res');
 if(p.error&&!p.gtin){res.innerHTML=`<div class="res"><p class="st bad">Couldn’t read that barcode: ${esc(p.error)}</p></div>`;return}
 const sku=p.gtin?GT[p.gtin]:null;
 const days=p.expiry?Math.round((p.expiry-today)/864e5):null;
 const inv=p.lot?D.lots.find(l=>l.lot===p.lot):null;
 const risk=p.lot?A.find(a=>a.lot===p.lot):null;
 const here=sel.value;
 let st,cls;
 if(days!==null&&days<0){st=`Expired ${-days} days ago. Pull from the shelf and quarantine; do not use.`;cls='bad'}
 else if(!sku){st='GTIN not in the Brightwater catalog. Saved for review.';cls='warn'}
 else if(inv&&inv.sku!==sku.id){st='Lot belongs to a different product in the system. Check the label.';cls='bad'}
 else if(risk){st=`At risk: ${risk.left} units projected to expire unused. Agent recommends: ${risk.action}.`;cls='warn'}
 else if(inv){st='Healthy: this site will use this lot before it expires.';cls='ok'}
 else{st='Lot not in inventory yet. Recorded as a new count at this site.';cls='warn'}
 const where=inv&&inv.site!==here?`<p class="muted" style="margin:6px 0 0">System shows this lot at ${esc(ST[inv.site].name)}, not ${esc(ST[here].name)}: location updated on save.</p>`:'';
 res.innerHTML=`<div class="res"><h3>${sku?esc(sku.name):'Unknown product'}</h3>${kv([['GTIN',esc(p.gtin||'none')+(p.gtin&&!p.gtinOk?' (check digit fails)':'')],['Lot',esc(p.lot||'none')],['Expires',p.expiry?esc(p.expiry.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}))+(days!==null?` (${days} days)`:''):'none on label'],...(p.serial?[['Serial',esc(p.serial)]]:[]),['Site',esc(ST[here].name)]])}<p class="st ${cls}">${esc(st)}</p>${where}<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">${risk?`<button class="pri" id="r-open">Open recommendation</button>`:''}${p.lot?`<button id="r-ask">Ask the agent about this lot</button>`:''}</div></div>`;
 if(risk)$('#r-open').onclick=()=>{go('brief');openLot(risk.lot)};
 if(p.lot)$('#r-ask').onclick=()=>{go('ask');$('#q').value=`I just scanned lot ${p.lot} at ${ST[here].name}. What should I do with it?`;ask()};
 const rec={gtin:p.gtin||'',lot:p.lot||'',exp:p.expiry?p.expiry.getTime():null,serial:p.serial||'',site:here,product:sku?sku.name:'Unknown',status:cls,at:Date.now()};
 saveScan(rec);$('#sc').value='';$('#sc').focus();
}
async function saveScan(r){
 if(db){try{await db.collection('scans').add(r)}catch(e){$('#dbst').textContent='Not saved';scans.unshift(r);drawScans()}}
 else{scans.unshift(r);drawScans()}
}
function drawScans(){
 $('#scans tbody').innerHTML=scans.slice(0,25).map(s=>`<tr><td>${esc(new Date(s.at).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}))}</td><td>${esc(s.product)}</td><td>${esc(s.lot)}</td><td>${s.exp?esc(new Date(s.exp).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})):''}</td><td>${esc((ST[s.site]||{}).name||s.site)}</td></tr>`).join('');
 $('#scans-empty').hidden=scans.length>0;
}
$('#scanf').addEventListener('submit',e=>{e.preventDefault();handle($('#sc').value)});
$('#photo').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;const st=$('#ph-st');st.textContent='Reading the label…';
 try{await libs;if(!window.ZXing)throw new Error('reader');const hints=new Map();hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS,[ZXing.BarcodeFormat.DATA_MATRIX,ZXing.BarcodeFormat.CODE_128,ZXing.BarcodeFormat.QR_CODE,ZXing.BarcodeFormat.EAN_13,ZXing.BarcodeFormat.UPC_A]);hints.set(ZXing.DecodeHintType.TRY_HARDER,true);
  const url=URL.createObjectURL(f);const r=await new ZXing.BrowserMultiFormatReader(hints).decodeFromImageUrl(url);URL.revokeObjectURL(url);st.textContent='Read a '+r.getBarcodeFormat?.()+' barcode';st.textContent='Barcode read';handle(r.getText())}
 catch(err){st.textContent='No barcode found in that photo. Try closer, flatter and well lit.'}
 e.target.value=''});
drawScans();
(window.claude&&window.claude.use?window.claude.use('db'):Promise.resolve(null)).then(x=>{db=x;if(!db){$('#dbst').textContent='Kept on this screen only';return}
 const t=setTimeout(()=>{$('#dbst').textContent='Saving offline'},10000);
 db.collection('scans').orderBy('at','desc').limit(25).onSnapshot(s=>{clearTimeout(t);scans=s.docs.map(d=>d.data());drawScans();$('#dbst').textContent='Saved to database'},()=>{clearTimeout(t);$('#dbst').textContent='Not saved'})}).catch(()=>{$('#dbst').textContent='Kept on this screen only'});
