// ---- GS1 barcode parsing ----
function gtinCheck(d13){let s=0;for(let i=0;i<13;i++)s+=(+d13[i])*((i%2===0)?3:1);return String((10-s%10)%10)}
function gtinValid(g){return /^\d{14}$/.test(g)&&gtinCheck(g.slice(0,13))===g[13]}
const AI_FIXED={'00':18,'01':14,'02':14,'11':6,'12':6,'13':6,'15':6,'16':6,'17':6,'20':2};
const AI_VAR={'10':20,'21':20,'22':20,'30':8,'37':8,'240':30,'241':30,'250':30,'400':30,'710':20};
function parseGS1(raw){
 let s=String(raw||'').trim().replace(/^\][A-Za-z]\d/,'').replace(/[|~^]/g,'\x1d').replace(/\x1d+$/,'').replace(/^\x1d/,'');
 const out={raw:String(raw||''),fields:{}};
 if(!s){out.error='Nothing scanned';return out}
 if(/^\d{8}$|^\d{12,14}$/.test(s)){out.fields['01']=s.padStart(14,'0');return finish(out)}
 if(s.includes('(')){const re=/\((\d{2,4})\)([^(]*)/g;let m;while((m=re.exec(s)))out.fields[m[1]]=m[2].replace(/\x1d/g,'').trim();return finish(out)}
 let i=0,guard=0;
 while(i<s.length&&guard++<20){
  if(s[i]==='\x1d'){i++;continue}
  const a2=s.slice(i,i+2),a3=s.slice(i,i+3);
  if(AI_FIXED[a2]){out.fields[a2]=s.slice(i+2,i+2+AI_FIXED[a2]);i+=2+AI_FIXED[a2];continue}
  const ai=AI_VAR[a3]?a3:AI_VAR[a2]?a2:null;
  if(!ai){out.error='Unrecognised data at “'+s.slice(i,i+6)+'”';break}
  let j=s.indexOf('\x1d',i+ai.length);let v=j<0?s.slice(i+ai.length):s.slice(i+ai.length,j);
  if(j<0){const m=v.match(/^(.+?)(17\d{6})$/);if(m){out.fields[ai]=m[1];out.fields['17']=m[2].slice(2);break}}
  out.fields[ai]=v.slice(0,AI_VAR[ai]);i=j<0?s.length:j+1;
 }
 return finish(out);
}
function gs1Date(v){if(!/^\d{6}$/.test(v||''))return null;const y=2000+ +v.slice(0,2),m=+v.slice(2,4);let d=+v.slice(4,6);if(m<1||m>12)return null;if(d===0)d=new Date(y,m,0).getDate();return new Date(y,m-1,d)}
function finish(o){const f=o.fields;o.gtin=f['01']||f['02']||null;o.lot=f['10']||null;o.serial=f['21']||null;o.expiry=gs1Date(f['17']);o.gtinOk=o.gtin?gtinValid(o.gtin):false;if(!o.gtin&&!o.lot&&!o.error)o.error='No GTIN or lot found';return o}
function gs1String(gtin,exp,lot){return `(01)${gtin}(17)${exp}(10)${lot}`}
if(typeof module!=='undefined')module.exports={parseGS1,gtinValid,gtinCheck};
