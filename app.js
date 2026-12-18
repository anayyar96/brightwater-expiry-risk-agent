{
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const D=buildData(4);const A=analyze(D);
const SK=Object.fromEntries(SKUS.map(s=>[s.id,s])),ST=Object.fromEntries(SITES.map(s=>[s.id,s]));
const usd=n=>'$'+Math.round(n).toLocaleString('en-US');
const k=n=>n>=1e6?'$'+(n/1e6).toFixed(2)+'M':n>=1e3?'$'+Math.round(n/1e3)+'K':usd(n);
const today=new Date();today.setHours(0,0,0,0);
const dateIn=d=>{const x=new Date(today);x.setDate(x.getDate()+d);return x.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})};
const PARTNER='ClearPath Surgical Partners';
let approved={};try{approved=JSON.parse(localStorage.getItem('bw-approved')||'{}')}catch(e){}
const save=()=>{try{localStorage.setItem('bw-approved',JSON.stringify(approved))}catch(e){}};
$('#who').textContent='Supply planner · '+today.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
let sample=null;
const toast=t=>{const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>e.classList.remove('on'),2600)};

// ---------- rule-based text (also the fallback) ----------
function recText(a){
 const s=SK[a.sku];
 if(a.action==='Transfer')return a.to.map(t=>`Move ${t.qty} units to ${ST[t.site].name} (uses about ${t.rate}/day, ${t.onhand} on hand)`).join('; ')+`. Arrives with ${a.days-5} days of shelf life. Recovers ${usd(a.recovered)}.`;
 if(a.action==='Discount')return `No hospital can use ${a.left} units in ${a.days} days. Offer them to ${PARTNER} at 40% off. Recovers about ${usd(a.recovered)} instead of $0.`;
 return `Only ${a.days} days left, too short to move or sell. Reserve ${usd(a.value)} for write-off and lower the par level at ${ST[a.site].name} so this doesn’t repeat.`;
}
function lotFacts(a){const s=SK[a.sku];return{lot:a.lot,product:`${s.id} ${s.name}`,unit_cost:s.cost,location:ST[a.site].name,location_type:ST[a.site].type,units_on_hand:a.qty,expires:dateIn(a.days),days_to_expiry:a.days,usage_per_day_here:a.rate,units_ahead_in_fefo_order:a.ahead,units_this_site_will_use:a.usable,units_projected_to_expire:a.left,value_at_risk:a.value,par_level_too_high:a.par,recommended_action:a.action,recommendation:recText(a),recoverable_value:a.recovered,approved:!!approved[a.lot]}}

// ---------- KPIs, bars, table ----------
let filter='All';
function render(){
 const tot=A.reduce((x,a)=>x+a.value,0),rec=A.reduce((x,a)=>x+a.recovered,0);
 const ap=A.filter(a=>approved[a.lot]);const apv=ap.reduce((x,a)=>x+a.recovered,0);
 $('#k-lots').textContent=A.length;$('#k-val').textContent=k(tot);$('#k-rec').textContent=k(rec);$('#k-app').textContent=k(apv);
 $('#k-appl').textContent=`approved so far today (${ap.length} actions)`;
 const W=[[0,30],[31,60],[61,90],[91,120]].map(([lo,hi])=>{const xs=A.filter(a=>a.days>=lo&&a.days<=hi);const v=xs.reduce((x,a)=>x+a.value,0);const g=xs.filter(a=>approved[a.lot]).reduce((x,a)=>x+a.recovered,0);return{lo,hi,v,g}});
 const mx=Math.max(...W.map(w=>w.v),1);
 $('#bars').innerHTML=W.map(w=>`<div class="bar"><span>${w.lo}–${w.hi} days</span><div class="t" style="width:${(w.v/mx*100).toFixed(1)}%"><div class="g" style="width:${(w.g/(w.v||1)*100).toFixed(1)}%"></div><div class="f" style="flex:1"></div></div><span class="n" style="text-align:right">${k(w.v-w.g)}</span></div>`).join('');
 const acts=['All','Transfer','Discount','Write-off'];
 $('#chips').innerHTML=acts.map(x=>`<button aria-pressed="${x===filter}" data-f="${x}">${x==='All'?'All':x==='Write-off'?'Write-off':x+'s'} (${x==='All'?A.length:A.filter(a=>a.action===x).length})</button>`).join('');
 const rows=A.filter(a=>filter==='All'||a.action===filter);
 $('#tbl tbody').innerHTML=rows.map(a=>{const s=SK[a.sku];return`<tr class="click" tabindex="0" data-lot="${a.lot}"><td>${a.lot}</td><td>${esc(s.name)}</td><td>${esc(ST[a.site].name)}</td><td class="n"><span class="days ${a.days<45?'hot':''}">${a.days}</span></td><td class="n">${a.left.toLocaleString()}</td><td class="n">${usd(a.value)}</td><td>${approved[a.lot]?'<span class="act Approved">Approved</span> ':''}<span class="act ${a.action}">${a.action==='Transfer'?'Transfer to '+esc(ST[a.to[0].site].name)+(a.to.length>1?' +1':''):a.action==='Discount'?'Sell at discount':'Write off, fix par'}</span></td></tr>`}).join('');
 renderOps();renderCfo();
}
$('#chips').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;filter=b.dataset.f;render()});
$('#tbl').addEventListener('click',e=>{const r=e.target.closest('tr[data-lot]');if(r)openLot(r.dataset.lot)});
$('#tbl').addEventListener('keydown',e=>{const r=e.target.closest('tr[data-lot]');if(r&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openLot(r.dataset.lot)}});

// ---------- briefing ----------
function briefData(){
 const tot=A.reduce((x,a)=>x+a.value,0),rec=A.reduce((x,a)=>x+a.recovered,0);
 const bySite={};A.forEach(a=>{bySite[ST[a.site].name]=(bySite[ST[a.site].name]||0)+a.value});
 return{lots_at_risk:A.length,value_at_risk:Math.round(tot),recoverable:Math.round(rec),counts:{transfer:A.filter(a=>a.action==='Transfer').length,discount:A.filter(a=>a.action==='Discount').length,write_off:A.filter(a=>a.action==='Write-off').length},sites_with_par_too_high:[...new Set(A.filter(a=>a.par).map(a=>ST[a.site].name))],value_at_risk_by_site:Object.entries(bySite).sort((x,y)=>y[1]-x[1]).slice(0,4).map(([s,v])=>({site:s,value:Math.round(v)})),top_actions:A.slice(0,6).map(lotFacts)}}
function fallbackBrief(){const b=briefData(),t=A[0];return `${b.lots_at_risk} lots worth ${usd(b.value_at_risk)} will expire unused in the next 120 days if nothing changes. The recommended actions recover about ${usd(b.recoverable)}.\n\nStart with lot ${t.lot}: ${recText(t)}\n\n${b.counts.transfer} lots can move to hospitals that will use them in time, ${b.counts.discount} should be sold at a discount, and ${b.counts.write_off} are too close to expiry to save. Par levels look too high at ${b.sites_with_par_too_high.slice(0,3).join(', ')}.`}
async function brief(){
 const el=$('#brief');
 if(!sample){el.textContent=fallbackBrief();return}
 el.innerHTML='<span class="dot"></span> Reviewing '+D.lots.length+' lots across '+SITES.length+' locations…';
 const prompt=`You are the Expiry Risk Agent for Brightwater Medical, a maker and distributor of single-use surgical and wound-care products with consigned stock in hospitals.\nWrite this morning's briefing for the supply planner, in plain text (no markdown, no asterisks, no headings), at most 120 words, in 3 short paragraphs:\n1) The headline: lots and dollars at risk, and how much the recommended actions recover.\n2) The three actions to approve first, by value: lot number, product, site, and the one-line reason.\n3) One pattern worth fixing at the root (for example par levels set too high at specific sites), and what you need from the planner.\nUse only these numbers; do not invent any. Write dollars like $12,400.\nDATA:\n${JSON.stringify(briefData())}`;
 try{await sample(prompt,{onText:({text})=>{el.textContent=text}})}
 catch(e){el.textContent=fallbackBrief();if(e&&e.code==='not_granted'){sample=null;$('#noai').style.display='block'}}
}
$('#regen').addEventListener('click',brief);

// ---------- lot drawer ----------
let cur=null,ctl=null;
function noteLabel(a){return a.action==='Transfer'?`Draft note to materials manager at ${ST[a.to[0].site].name}`:a.action==='Discount'?`Draft offer to ${PARTNER}`:`Draft note to ${ST[a.site].name} about par level`}
function fallbackNote(a){const s=SK[a.sku];
 if(a.action==='Transfer')return `Hi, we’re sending ${a.to[0].qty} units of ${s.name} (lot ${a.lot}, expires ${dateIn(a.days)}) to your consignment shelf. Based on your usage this lot will be used well before expiry. No action needed; it arrives in about 5 days. Thank you, Brightwater Supply Planning`;
 if(a.action==='Discount')return `Hi, we have ${a.left} units of ${s.name} (lot ${a.lot}, expires ${dateIn(a.days)}) available at 40% off list. Can you use them before expiry? Happy to ship this week. Brightwater Supply Planning`;
 return `Hi, lot ${a.lot} of ${s.name} on your shelf will expire before it’s used. We’d like to lower your par level for this product to match your usage of about ${a.rate} per day, so you hold less stock and nothing expires. Can we confirm on a quick call? Brightwater Supply Planning`}
async function openLot(id){
 const a=A.find(x=>x.lot===id);if(!a)return;cur=a;const s=SK[a.sku];
 $('#d-sub').textContent=`Lot ${a.lot} · ${ST[a.site].name}`;$('#d-title').textContent=s.name;
 $('#d-facts').innerHTML=[[a.days+' days','left, expires '+dateIn(a.days)],[a.qty.toLocaleString(),'units on the shelf'],[a.rate+' / day','used at this site'],[a.left.toLocaleString(),'units will expire unused'],[usd(a.value),'value at risk'],[usd(a.recovered),'recoverable']].map(([b,t])=>`<div><b>${b}</b><span>${t}</span></div>`).join('');
 $('#d-math').innerHTML=`<div><span>Usage ${a.rate}/day × ${a.days} days</span><span>${Math.round(a.rate*a.days).toLocaleString()} units</span></div><div><span>Older lots of this product used first (FEFO)</span><span>− ${a.ahead.toLocaleString()} units</span></div><div><span>Units of this lot the site will use</span><span>${a.usable.toLocaleString()} of ${a.qty.toLocaleString()}</span></div><div class="tot"><span>Projected to expire × ${usd(s.cost)} unit cost</span><span>${usd(a.value)}</span></div>`;
 $('#d-rec').innerHTML=`<p style="margin:0 0 6px"><span class="act ${a.action}">${a.action}</span></p><p style="margin:0">${esc(recText(a))}</p>`+(a.action==='Transfer'?`<div class="scroll" style="margin-top:8px"><table><thead><tr><th>Send to</th><th class="n">Uses / day</th><th class="n">On hand</th><th class="n">Units</th></tr></thead><tbody>${a.to.map(t=>`<tr><td>${esc(ST[t.site].name)}</td><td class="n">${t.rate}</td><td class="n">${t.onhand}</td><td class="n">${t.qty}</td></tr>`).join('')}</tbody></table></div>`:'');
 $('#d-notel').textContent=noteLabel(a);
 const done=approved[a.lot];$('#d-ok').disabled=!!done;$('#d-st').textContent=done?'Approved '+done.at:'';
 $('#drawer').classList.add('open');$('#drawer').setAttribute('aria-hidden','false');$('#shade').classList.add('open');$('#d-close').focus();
 const why=$('#d-why'),note=$('#d-note');
 if(done){why.textContent=done.why||'';note.value=done.note||'';return}
 if(!sample){why.textContent='Rule-based: '+recText(a);note.value=fallbackNote(a);return}
 why.innerHTML='<span class="dot"></span> Thinking it through…';note.value='';
 if(ctl)ctl.abort();ctl=new AbortController();
 const prompt=`You are the Expiry Risk Agent for Brightwater Medical (single-use surgical and wound-care products, consigned in hospitals). A supply planner opened this at-risk lot. Using ONLY the facts below (do not invent numbers), return JSON with two string fields:\n"reasoning": 2 to 4 plain sentences for the planner: why this lot is at risk, why the recommended action is the best option versus the alternatives (transfer, discount, write-off), and the root cause if par level is too high.\n"note": the ${noteLabel(a).replace('Draft ','')}, under 90 words, friendly and specific (lot number, product, units, expiry date), signed "Brightwater Supply Planning". No patient information.\nFACTS:\n${JSON.stringify(lotFacts(a))}${a.action==='Transfer'?'\nDESTINATIONS:\n'+JSON.stringify(a.to.map(t=>({site:ST[t.site].name,uses_per_day:t.rate,on_hand:t.onhand,units:t.qty}))):''}`;
 try{const r=await sample.json(prompt,{signal:ctl.signal});if(cur!==a)return;why.textContent=String(r&&r.reasoning||'');note.value=String(r&&r.note||fallbackNote(a))}
 catch(e){if(e&&e.name==='AbortError')return;if(cur===a){why.textContent='Rule-based: '+recText(a);note.value=fallbackNote(a)}}
}
function closeLot(){$('#drawer').classList.remove('open');$('#drawer').setAttribute('aria-hidden','true');$('#shade').classList.remove('open');if(ctl)ctl.abort();cur=null}
$('#d-close').addEventListener('click',closeLot);$('#shade').addEventListener('click',closeLot);$('#d-no').addEventListener('click',closeLot);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&cur)closeLot()});
let toN=10420;
$('#d-ok').addEventListener('click',()=>{const a=cur;if(!a)return;
 const at=new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
 const orders=a.action==='Transfer'?a.to.map(t=>({no:'TO-'+(++toN),type:'Transfer order',from:ST[a.site].name,to:ST[t.site].name,qty:t.qty,value:t.qty*SK[a.sku].cost})):a.action==='Discount'?[{no:'SO-'+(++toN),type:'Sales order, 40% off',from:ST[a.site].name,to:PARTNER,qty:a.left,value:a.recovered}]:[{no:'ADJ-'+(++toN),type:'Write-off reserve + par change',from:ST[a.site].name,to:'Finance reserve',qty:a.left,value:-a.value}];
 approved[a.lot]={at,by:'Supply planner',note:$('#d-note').value,why:$('#d-why').textContent,orders};save();
 toast(`${a.action==='Transfer'?'Transfer':a.action==='Discount'?'Discount offer':'Write-off'} approved for lot ${a.lot}`);closeLot();render()});

// ---------- CFO dashboard ----------
function renderCfo(){
 const ok=a=>!!approved[a.lot];
 const tot=A.reduce((x,a)=>x+a.value,0);
 const got=A.filter(ok).reduce((x,a)=>x+a.recovered,0);
 const pend=A.filter(a=>!ok(a)).reduce((x,a)=>x+a.recovered,0);
 const loss=tot-got-pend;
 const reserve=A.filter(a=>a.action==='Write-off').reduce((x,a)=>x+a.value,0);
 $('#cfo-head').textContent=got>0?`${k(got)} of ${k(tot)} in expiring stock recovered so far, ${k(pend)} more awaiting approval`:`${k(tot)} of stock will expire unused in the next 120 days; ${k(pend)} of it is recoverable`;
 $('#cfo-kpis').innerHTML=[['risk',k(tot),'stock projected to expire unused'],['good',k(got),'recovered by approved actions'],['',k(pend),'recoverable, awaiting approval'],['risk',k(loss),'unavoidable write-off (incl. discount loss)']].map(([c,v,l])=>`<div class="kpi ${c}"><div class="v">${v}</div><div class="l">${l}</div></div>`).join('');
 const W=[[0,30],[31,60],[61,90],[91,120]].map(([lo,hi],i)=>{const xs=A.filter(a=>a.days>=lo&&a.days<=hi);const g=xs.filter(ok).reduce((x,a)=>x+a.recovered,0),p=xs.filter(a=>!ok(a)).reduce((x,a)=>x+a.recovered,0),v=xs.reduce((x,a)=>x+a.value,0);const d=new Date(today);d.setDate(d.getDate()+hi);return{g,p,f:v-g-p,v,m:(i?'By ':'Next 30 days, to ')+d.toLocaleDateString('en-US',{month:'short',day:'numeric'})}});
 const mx=Math.max(...W.map(w=>w.v),1);
 $('#cfo-cols').innerHTML=W.map(w=>`<div class="col"><div class="v">${k(w.v)}</div><div class="stk" style="height:${(w.v/mx*170).toFixed(0)}px" role="img" aria-label="${k(w.v)} at risk: ${k(w.g)} recovered, ${k(w.p)} awaiting approval, ${k(w.f)} written off"><div style="height:${(w.g/(w.v||1)*100).toFixed(1)}%;background:var(--teal)"></div><div class="p" style="height:${(w.p/(w.v||1)*100).toFixed(1)}%"></div><div style="height:${(w.f/(w.v||1)*100).toFixed(1)}%;background:var(--amber)"></div></div><div class="m">${esc(w.m)}</div></div>`).join('');
 const bs={};A.forEach(a=>{const s=bs[a.site]||(bs[a.site]={v:0,g:0});s.v+=a.value;if(ok(a))s.g+=a.recovered});
 const rows=Object.entries(bs).sort((x,y)=>y[1].v-x[1].v).slice(0,6),smx=rows.length?rows[0][1].v:1;
 $('#cfo-sites').innerHTML=rows.map(([id,s])=>`<div class="srow"><span>${esc(ST[id].name)}</span><div class="t" style="width:${(s.v/smx*100).toFixed(1)}%"><div class="g" style="width:${(s.g/s.v*100).toFixed(1)}%"></div><div class="f" style="flex:1"></div></div><span class="n" style="text-align:right">${k(s.v-s.g)}</span></div>`).join('');
 const par=[...new Set(A.filter(a=>a.par).map(a=>ST[a.site].name))];
 const np=A.filter(a=>a.par).length;
 $('#cfo-par').textContent=`Root cause: ${np===A.length?'every':np+' of '+A.length} at-risk lot${np===1?'':'s'} sat at a site holding more than 90 days of usage, across ${par.length} sites. Lowering those par levels stops the next round. Write-off reserve needed for lots too close to expiry to save: ${usd(reserve)}.`;
 const bp={};A.forEach(a=>{const s=bp[a.sku]||(bp[a.sku]={n:0,v:0,g:0});s.n++;s.v+=a.value;if(ok(a))s.g+=a.recovered});
 $('#cfo-prod tbody').innerHTML=Object.entries(bp).sort((x,y)=>y[1].v-x[1].v).slice(0,6).map(([id,s])=>`<tr><td>${esc(SK[id].name)}</td><td class="n">${s.n}</td><td class="n">${usd(s.v)}</td><td class="n">${usd(s.g)}</td><td class="n">${usd(s.v-s.g)}</td></tr>`).join('');
}

// ---------- operations ----------
function renderOps(){
 const list=A.filter(a=>approved[a.lot]).flatMap(a=>approved[a.lot].orders.map(o=>({...o,lot:a.lot,sku:a.sku,at:approved[a.lot].at})));
 $('#tos tbody').innerHTML=list.map(o=>`<tr><td>${esc(o.no)}<div class="muted">${esc(o.type)}</div></td><td>${esc(o.lot)}</td><td>${esc(SK[o.sku].name)}</td><td>${esc(o.from)}</td><td>${esc(o.to)}</td><td class="n">${o.qty}</td><td class="n">${usd(o.value)}</td><td>Pending fulfillment (FEFO pick)</td></tr>`).join('');
 $('#tos-empty').hidden=list.length>0;
 const au=A.filter(a=>approved[a.lot]);
 $('#audit').innerHTML=au.length?au.map(a=>`<p style="margin:0 0 8px"><b>${esc(approved[a.lot].at)}</b> · ${esc(approved[a.lot].by)} approved <b>${esc(a.action)}</b> for lot ${esc(a.lot)} (${usd(a.value)} at risk). Recommendation by Expiry Risk Agent; reasoning and note saved with the record.</p>`).join(''):'Nothing approved yet.';
}
$('#tracef').addEventListener('submit',e=>{e.preventDefault();const q=$('#tq').value.trim().toUpperCase();const ls=D.lots.filter(l=>l.lot===q);const out=$('#trace');
 if(!ls.length){out.textContent='No lot found with that number.';return}
 out.innerHTML=ls.map(l=>{const a=A.find(x=>x.lot===l.lot),ap=approved[l.lot];return `<p style="margin:0 0 6px"><b>${esc(SK[l.sku].name)}</b>, expires ${dateIn(l.days)}</p><p style="margin:0">Received at ${esc(ST[l.src].name)} ${l.recv} days ago → shipped to ${esc(ST[l.site].name)} (${l.qty} units on the shelf).${ap?' Today: '+ap.orders.map(o=>esc(o.type)+' '+esc(o.no)+' to '+esc(o.to)+', '+o.qty+' units').join('; ')+'.':''}${a?' Flagged by the agent: '+a.left+' units projected to expire.':''}</p>`}).join('')});
$('#reset').addEventListener('click',()=>{approved={};save();render();toast('Demo reset')});

// ---------- tabs ----------
document.querySelector('nav').addEventListener('click',e=>{const b=e.target.closest('button[data-v]');if(!b)return;
 for(const t of document.querySelectorAll('nav button'))t.setAttribute('aria-selected',t===b);
 for(const v of ['brief','scan','ask','ops','cfo'])$('#v-'+v).hidden=v!==b.dataset.v;
 if(b.dataset.v==='ask')$('#q').focus();if(b.dataset.v==='scan')scanShown()});
function go(v){const b=document.querySelector('nav button[data-v='+v+']');if(b)b.click()}

// ---------- ask the agent ----------
const SUG=['What happens if we do nothing?','Which at-risk lots are at Halverson General?','Where can the collagen wound matrix go before it expires?','Which sites should we lower par levels at?'];
$('#sugg').innerHTML=SUG.map(s=>`<button type="button">${esc(s)}</button>`).join('');
$('#sugg').addEventListener('click',e=>{const b=e.target.closest('button');if(b){$('#q').value=b.textContent;ask()}});
const hist=[];
const findSite=n=>n?SITES.find(s=>s.id.toLowerCase()===String(n).toLowerCase()||s.name.toLowerCase().includes(String(n).toLowerCase())):null;
const findSku=n=>n?SKUS.find(s=>s.id.toLowerCase()===String(n).toLowerCase()||s.name.toLowerCase().includes(String(n).toLowerCase())):null;
const TOOLS=[
 {name:'search_at_risk_lots',description:'List lots projected to expire unused within 120 days. Optional filters: site (name or id, partial ok), product (name or SKU, partial ok), max_days, action (Transfer, Discount, Write-off).',inputSchema:{type:'object',properties:{site:{type:'string'},product:{type:'string'},max_days:{type:'number'},action:{type:'string'}}},
  execute:i=>{const s=findSite(i.site),p=findSku(i.product);if(i.site&&!s)return{error:'No site matches '+i.site};if(i.product&&!p)return{error:'No product matches '+i.product};
   const r=A.filter(a=>(!s||a.site===s.id)&&(!p||a.sku===p.id)&&(!i.max_days||a.days<=i.max_days)&&(!i.action||a.action.toLowerCase()===String(i.action).toLowerCase()));
   return{count:r.length,total_value_at_risk:Math.round(r.reduce((x,a)=>x+a.value,0)),total_recoverable:Math.round(r.reduce((x,a)=>x+a.recovered,0)),lots:r.slice(0,12).map(a=>({lot:a.lot,product:SK[a.sku].name,site:ST[a.site].name,days_left:a.days,units_expiring:a.left,value_at_risk:a.value,action:a.action,approved:!!approved[a.lot]}))}}},
 {name:'get_lot',description:'Full facts, math and recommendation for one lot number.',inputSchema:{type:'object',properties:{lot:{type:'string'}},required:['lot']},
  execute:i=>{const id=String(i.lot).toUpperCase();const a=A.find(x=>x.lot===id);if(a)return{...lotFacts(a),destinations:a.to.map(t=>({site:ST[t.site].name,uses_per_day:t.rate,on_hand:t.onhand,units:t.qty}))};const l=D.lots.find(x=>x.lot===id);if(l)return{lot:l.lot,product:SK[l.sku].name,site:ST[l.site].name,units:l.qty,days_to_expiry:l.days,at_risk:false};return{error:'Lot not found'}}},
 {name:'usage_by_site',description:'For one product, each site’s daily usage and units on hand, to judge where stock would be used fastest.',inputSchema:{type:'object',properties:{product:{type:'string'}},required:['product']},
  execute:i=>{const p=findSku(i.product);if(!p)return{error:'No product matches '+i.product};return{product:p.name,sites:SITES.filter(s=>s.type!=='DC').map(s=>({site:s.name,uses_per_day:D.usage[s.id+'|'+p.id]||0,on_hand:D.lots.filter(l=>l.site===s.id&&l.sku===p.id).reduce((x,l)=>x+l.qty,0)})).filter(x=>x.uses_per_day>0||x.on_hand>0).sort((x,y)=>y.uses_per_day-x.uses_per_day)}}},
 {name:'portfolio_summary',description:'Totals: lots at risk, value at risk, recoverable value, counts by action, value approved so far, and sites whose par levels look too high.',inputSchema:{type:'object',properties:{}},
  execute:()=>({...briefData(),top_actions:undefined,approved_value:Math.round(A.filter(a=>approved[a.lot]).reduce((x,a)=>x+a.recovered,0)),annual_writeoffs_last_year:3100000})}];
const SYS=`You are the Expiry Risk Agent for Brightwater Medical, a maker and distributor of single-use surgical and wound-care products with stock consigned in 120 hospitals and surgery centers (15 shown in this view). You help the supply planner prevent expired-product write-offs. Use the tools to look up facts before answering; never invent numbers, lots or sites. You cannot approve or move stock: recommend, and tell the planner to approve on the briefing. Answer in plain text (no markdown, no asterisks), takeaway first, under 120 words. Dollars like $12,400. Today is ${today.toDateString()}.`;
function bubble(cls,t){const d=document.createElement('div');d.className='msg '+cls;d.textContent=t;$('#chat').appendChild(d);d.scrollIntoView({block:'nearest'});return d}
let busy=false;
async function ask(){const q=$('#q').value.trim();if(!q||busy)return;$('#q').value='';bubble('u',q);
 if(!sample){bubble('a','Claude isn’t connected in this view. Open the page on claude.ai and allow it to use Claude to ask questions.');return}
 busy=true;$('#send').disabled=true;
 hist.push({role:'user',content:q});
 const msgs=hist.map((m,i)=>i===0?{role:'user',content:SYS+'\n\nPlanner: '+m.content}:m);
 const out=bubble('a','');out.innerHTML='<span class="dot"></span>';
 const tools=TOOLS.map(t=>({...t,execute:async inp=>{bubble('t','Looking up: '+t.name.replace(/_/g,' ')+(inp&&Object.keys(inp).length?' '+JSON.stringify(inp):''));return t.execute(inp||{})}}));
 try{const r=await sample(msgs,{tools,cache:false,onText:({text})=>{out.textContent=text}});out.textContent=r.text;hist.push({role:'assistant',content:r.text})}
 catch(e){out.textContent=e&&e.code==='rate_limited'?'Claude is busy. Try again in a moment.':'Something went wrong asking Claude.';hist.pop()}
 busy=false;$('#send').disabled=false}
$('#askf').addEventListener('submit',e=>{e.preventDefault();ask()});

// ---------- scan ----------
/*SCAN*/
// ---------- boot ----------
render();
$('#brief').textContent='Connecting to Claude…';
const fb=setTimeout(()=>{if(!sample){$('#brief').textContent=fallbackBrief()}},8000);
(window.claude&&window.claude.use?window.claude.use('sample'):Promise.resolve(null)).then(s=>{sample=s;clearTimeout(fb);if(!s){$('#noai').style.display='block';document.querySelectorAll('.badge').forEach(b=>{if(/Claude/.test(b.textContent))b.textContent='Rule-based (Claude offline)'})}brief()}).catch(()=>{clearTimeout(fb);$('#noai').style.display='block';$('#brief').textContent=fallbackBrief()});
}
