/* Kesesuaian agroforestri, informasiserangga.com
   Data tanaman, lokasi dan sumber ada di folder data/. Layanan terbuka dipanggil langsung dari peramban. */
(function(){
"use strict";
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=n=>Math.round(n).toLocaleString("id-ID");
const dec=(n,d=1)=>Number(n).toFixed(d).replace(".",",");
const HARI=[31,28,31,30,31,30,31,31,30,31,30,31];
const BLN=["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
const BULANKERING=60; // mm per bulan, batas bulan kering Schmidt-Ferguson
const LAPSE=0.006;    // °C per meter

const BLOK={
perlindungan:{nama:"Perlindungan",ket:"Bagian inti untuk menjaga ekosistem. Tidak untuk budidaya; penanaman hanya pengayaan jenis asli atas izin pengelola."},
pemanfaatan:{nama:"Pemanfaatan",ket:"Untuk wisata alam dan jasa lingkungan. Kemitraan dengan masyarakat dimungkinkan, misalnya kopi di bawah tegakan."},
tradisional:{nama:"Tradisional",ket:"Untuk pemanfaatan tradisional masyarakat setempat. Kategori umum kawasan konservasi; keberadaannya di Djuanda belum dipastikan."},
rehabilitasi:{nama:"Rehabilitasi",ket:"Untuk memulihkan lahan rusak. Diutamakan jenis pohon asli; tanaman komersial tidak menjadi tujuan."}
};
const MODE={kebun:"Tanaman perkebunan di bawah hutan",hutan:"Pohon hutan untuk kebun kopi"};
const SLOPE={landai:{nm:"Landai, di bawah 8%",p:0},sedang:{nm:"Sedang, 8 – 25%",p:1},curam:{nm:"Curam, 25 – 45%",p:2},sangat:{nm:"Sangat curam, di atas 45%",p:3}};
const kelasLereng=pct=>pct<8?"landai":pct<25?"sedang":pct<45?"curam":"sangat";
const STR=[null,{nm:"Pohon tinggi",r:"lebih dari 30 m"},{nm:"Kanopi",r:"15 – 30 m"},{nm:"Tajuk tengah",r:"5 – 15 m"},{nm:"Perdu dan kopi",r:"1 – 5 m"},{nm:"Lantai",r:"di bawah 2 m"}];

let PL=[],LOK=[],SUM={};
const st={lok:null,mode:"kebun",blok:"pemanfaatan",elev:1000,slope:"sedang",slopeUser:false,env:{},src:{},gbif:{},req:0};

/* ---------- jaringan ---------- */
async function getJSON(url,ms=15000){
  const ac=new AbortController();const t=setTimeout(()=>ac.abort(),ms);
  try{const r=await fetch(url,{signal:ac.signal});if(!r.ok)throw new Error("HTTP "+r.status);return await r.json();}
  finally{clearTimeout(t);}
}
async function pool(items,n,fn){const out=[];let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<items.length){const k=i++;try{out[k]=await fn(items[k]);}catch(e){out[k]=null;}}}));return out;}

/* ketinggian, rentang, dan lereng dari Copernicus DEM lewat Open-Meteo */
async function ambilDEM(lat,lon,r){
  const la=[],lo=[];
  for(let i=0;i<7;i++)for(let j=0;j<7;j++){la.push((lat-r+i*r/3).toFixed(5));lo.push((lon-r+j*r/3).toFixed(5));}
  const d=0.001;
  [[lat,lon],[lat+d,lon],[lat-d,lon],[lat,lon+d],[lat,lon-d]].forEach(([a,b])=>{la.push(a.toFixed(5));lo.push(b.toFixed(5));});
  const j=await getJSON(`https://api.open-meteo.com/v1/elevation?latitude=${la.join(",")}&longitude=${lo.join(",")}`);
  const e=j.elevation;if(!e||e.length<54)throw new Error("data ketinggian kosong");
  const g=e.slice(0,49).filter(v=>v!=null&&v>-100);
  const [c,n,s,ea,w]=e.slice(49);
  const my=2*d*111320,mx=2*d*111320*Math.cos(lat*Math.PI/180);
  const lereng=Math.hypot((ea-w)/mx,(n-s)/my)*100;
  return{elev:c,gridMin:Math.min(...g),gridMax:Math.max(...g),lereng};
}
/* iklim rata-rata 2001 – 2025 dari NASA POWER */
async function ambilIklim(lat,lon){
  const j=await getJSON(`https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=T2M,PRECTOTCORR&community=AG&longitude=${lon.toFixed(4)}&latitude=${lat.toFixed(4)}&format=JSON`,20000);
  const p=j.properties.parameter,k=["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
  const mm=k.map(m=>p.PRECTOTCORR[m]);if(mm.some(v=>v==null||v<0))throw new Error("data hujan kosong");
  return{tGrid:p.T2M.ANN,elevGrid:j.geometry.coordinates[2],hujanBulanan:mm};
}
/* tanah dari ISRIC SoilGrids; layanan sering dijeda, jadi waktu tunggu pendek */
async function ambilTanah(lat,lon){
  const u=`https://rest.isric.org/soilgrids/v2.0/properties/query?lon=${lon.toFixed(4)}&lat=${lat.toFixed(4)}&property=phh2o&property=clay&property=soc&depth=0-5cm&depth=15-30cm&value=mean`;
  const j=await getJSON(u,10000);const o={};
  (j.properties&&j.properties.layers||[]).forEach(L=>{const f=L.unit_measure&&L.unit_measure.d_factor||1;const v=L.depths.map(x=>x.values&&x.values.mean).filter(v=>v!=null);if(v.length)o[L.name]=v.reduce((a,b)=>a+b,0)/v.length/f;});
  if(o.phh2o==null)throw new Error("data tanah kosong");
  try{const c=await getJSON(`https://rest.isric.org/soilgrids/v2.0/classification/query?lon=${lon.toFixed(4)}&lat=${lat.toFixed(4)}&number_classes=1`,8000);o.wrb=c.wrb_class_name;}catch(e){}
  return o;
}
/* serangga tercatat di GBIF dalam 25 km */
async function ambilGBIF(lat,lon){
  const j=await getJSON(`https://api.gbif.org/v1/occurrence/search?classKey=216&geoDistance=${lat.toFixed(4)},${lon.toFixed(4)},25km&limit=0&facet=speciesKey&facetLimit=12`);
  const f=(j.facets&&j.facets[0]&&j.facets[0].counts)||[];
  const top=await pool(f,4,async x=>{const s=await getJSON("https://api.gbif.org/v1/species/"+x.name,10000);return{key:x.name,n:x.count,sci:s.canonicalName||s.scientificName,ordo:s.order,fam:s.family,nama:s.vernacularName||""};});
  return{total:j.count,top:top.filter(Boolean)};
}
async function hitungSerangga(names){
  const L=st.lok,todo=names.filter(n=>!(n in st.gbif));
  /* satu hitungan GBIF, dicoba ulang sekali bila lambat atau gagal */
  const hitung=async url=>{for(let k=0;k<2;k++){try{return (await getJSON(url,20000)).count;}catch(e){}}return null;};
  await pool(todo,3,async n=>{
    const q="scientificName="+encodeURIComponent(n);
    const [a,b]=await Promise.all([
      hitung(`https://api.gbif.org/v1/occurrence/search?${q}&geoDistance=${L.lat.toFixed(4)},${L.lon.toFixed(4)},50km&limit=0`),
      hitung(`https://api.gbif.org/v1/occurrence/search?${q}&country=ID&limit=0`)]);
    if(st.lok===L&&(a!=null||b!=null))st.gbif[n]={dekat:a,id:b};
  });
}

/* ---------- lingkungan aktif ---------- */
function terapkanCuplikan(L){
  const c=L.cuplikan;st.env={};st.src={dem:"none",iklim:"none",tanah:"none",gbif:"none"};
  if(!c)return;
  Object.assign(st.env,{elev:c.elev,gridMin:c.gridMin,gridMax:c.gridMax,lereng:c.lereng,tGrid:c.tGrid,elevGrid:c.elevGrid,hujanBulanan:c.hujanBulanan,gbifTotal:c.gbifTotal});
  st.src={dem:"snap",iklim:"snap",tanah:"none",gbif:"snap"};
}
function hujanTahunan(){const m=st.env.hujanBulanan;return m?m.reduce((a,v,i)=>a+v*HARI[i],0):null;}
function bulanKering(){const m=st.env.hujanBulanan;return m?m.filter((v,i)=>v*HARI[i]<BULANKERING).length:null;}
function suhu(h){const e=st.env;return e.tGrid==null?null:e.tGrid+LAPSE*(e.elevGrid-h);}

async function muatLangsung(){
  const L=st.lok,id=++st.req,r=L.radiusGrid||0.02;
  ["dem","iklim","tanah","gbif"].forEach(k=>{if(st.src[k]!=="snap")st.src[k]="wait";});status();
  const job=(k,p,ok)=>p.then(v=>{if(id!==st.req)return;ok(v);st.src[k]="ok";}).catch(()=>{if(id!==st.req)return;if(st.src[k]!=="snap")st.src[k]="no";}).finally(()=>{if(id===st.req)render();});
  await Promise.all([
    job("dem",ambilDEM(L.lat,L.lon,r),v=>{Object.assign(st.env,v);st.elev=Math.round(v.elev/10)*10;if(!st.slopeUser)st.slope=kelasLereng(v.lereng);}),
    job("iklim",ambilIklim(L.lat,L.lon),v=>Object.assign(st.env,v)),
    job("tanah",ambilTanah(L.lat,L.lon),v=>{st.env.tanah=v;}),
    job("gbif",ambilGBIF(L.lat,L.lon),v=>{st.env.gbifTotal=v.total;st.env.gbifTop=v.top;})
  ]);
  if(id!==st.req)return;
  const names=[...new Set(pilih(kandidat()).flatMap(x=>x.p.pe.concat(x.p.be)).map(i=>i.sci).filter(Boolean))];
  try{await hitungSerangga(names);}catch(e){}
  if(id===st.req)bugs(kandidat());
}

function pilihLokasi(L,opt={}){
  st.lok=L;st.mode=L.mode||st.mode;st.blok=L.blokAwal||"pemanfaatan";st.slopeUser=false;st.gbif={};
  terapkanCuplikan(L);
  st.elev=Math.round((st.env.elev||1000)/10)*10;
  st.slope=st.env.lereng!=null?kelasLereng(st.env.lereng):"sedang";
  if(!opt.noHash){const h=L.id==="titik"?`#titik=${L.lat.toFixed(5)},${L.lon.toFixed(5)}`:"#"+L.id;if(location.hash!==h)history.replaceState(null,"",h);}
  render();petaKe(L);muatBlok(L);muatLangsung();
}
function titikBaru(lat,lon,nama){
  const kons=st.lok&&st.lok.id==="titik"?st.lok.konservasi:false;
  pilihLokasi({id:"titik",nama:"Titik lain",lengkap:nama||`titik ${dec(lat,4)}, ${dec(lon,4)}`,lat,lon,radiusGrid:0.02,mode:st.mode,konservasi:kons,
    tanya:"",tegakan:st.mode==="kebun"?["Tegakan hutan"]:["Kopi"],fakta:[]});
}

/* ---------- penilaian ---------- */
function ramp(v,a,b,c,d){if(v==null||a==null)return null;if(v<a||v>d)return 0;if(v<b)return(v-a)/(b-a);if(v<=c)return 1;return(d-v)/(d-c);}
function rentang(v,a,b,oa,ob,soft){if(v>=oa&&v<=ob)return 100;if(v>=a&&v<=b){const d=v<oa?(oa-v)/Math.max(oa-a,1):(v-ob)/Math.max(b-ob,1);return 100-30*d;}const d=v<a?a-v:v-b;return Math.max(0,70-70*d/soft);}

function izin(p){
  const L=st.lok;
  if(!L.konservasi)return p.kons==="invasif"?{ok:"ya",t:"Jenis asing yang dapat menyebar: tanam terkendali dan jauh dari batas hutan lindung."}:{ok:"ya",t:""};
  const b=st.blok;
  if(p.kons==="invasif")return{ok:"tidak",t:"Jenis asing yang dapat menyebar; dihindari di kawasan konservasi."};
  if(b==="perlindungan")return p.kons==="asli"&&p.tags.includes("hutan")?{ok:"syarat",t:"Hanya pengayaan jenis asli dengan izin pengelola."}:{ok:"tidak",t:"Blok perlindungan tidak untuk budidaya."};
  if(b==="rehabilitasi"){if(p.kons==="asli")return p.tags.includes("hutan")?{ok:"ya",t:"Jenis asli untuk pemulihan."}:{ok:"syarat",t:"Jenis asli serbaguna, dapat ikut dalam pemulihan bila disetujui pengelola."};return{ok:"tidak",t:"Rehabilitasi mengutamakan jenis asli."};}
  if(b==="pemanfaatan"){if(p.kons==="asli")return{ok:"ya",t:"Jenis asli, sejalan dengan fungsi kawasan."};return{ok:"syarat",t:p.kons==="hhbk"?"Melalui kemitraan konservasi dengan pengelola.":"Jenis asing; perlu persetujuan pengelola."};}
  if(b==="tradisional"){if(p.kons==="eksotik")return{ok:"syarat",t:"Jenis asing; perlu persetujuan pengelola."};return{ok:"ya",t:"Pemanfaatan tradisional oleh masyarakat setempat."};}
  return{ok:"ya",t:""};
}

function nilai(p){
  const h=st.elev,T=suhu(h),R=hujanTahunan(),why=[];let sc,est=false;
  const rg=a=>`${fmt(a[1])} – ${fmt(a[2])}`;
  if(p.ec&&T!=null&&R!=null){
    const e=p.ec,ts=ramp(T,...e.t),rs=ramp(R,...e.r);
    const ker=e.kerabat?` (angka dari jenis kerabat ${e.sp})`:"";
    why.push(`Suhu ± ${dec(T)} °C; optimum EcoCrop ${dec(e.t[1],0)} – ${dec(e.t[2],0)} °C${ts===1?"":ts===0?", di luar batas":", mendekati batas"}${ker}.`);
    why.push(`Hujan ± ${fmt(R)} mm/thn; optimum ${rg(e.r)} mm${rs===1?"":rs===0?", di luar batas "+fmt(e.r[0])+" – "+fmt(e.r[3])+" mm":", mendekati batas"}.`);
    sc=ts===0?0:100*(0.6*ts+0.4*rs);
    if(e.alt&&h>e.alt){const f=Math.max(0,1-(h-e.alt)/400);sc*=f;why.push(`Di atas ketinggian maksimum EcoCrop ${fmt(e.alt)} mdpl.`);}
    if(e.ph&&e.ph[1]!=null&&st.env.tanah&&st.env.tanah.phh2o!=null){const ph=st.env.tanah.phh2o;if(ph<e.ph[1]||ph>e.ph[2])why.push(`pH tanah model ${dec(ph)} di luar optimum ${dec(e.ph[1])} – ${dec(e.ph[2])}; cek dengan uji tanah.`);}
  }else{
    const q=p.perkiraan||{el:[0,3000],op:[0,3000]};est=true;
    sc=rentang(h,q.el[0],q.el[1],q.op[0],q.op[1],250);
    why.push(`Belum ada di EcoCrop; dinilai dari perkiraan rentang ${fmt(q.el[0])} – ${fmt(q.el[1])} mdpl.`);
  }
  if(p.lokal){const[a,b]=p.lokal.el;if(h<a||h>b){const d=h<a?a-h:h-b;sc*=Math.max(0,1-d/500);why.push(`Di luar anjuran ${p.lokal.ket.split(":")[0]} ${fmt(a)} – ${fmt(b)} mdpl.`);}}
  if(p.bulanKering){const bk=bulanKering();if(bk!=null&&(bk<p.bulanKering[0]||bk>p.bulanKering[1]))why.push(`${bk} bulan kering per tahun; Kementan menganjurkan ${p.bulanKering[0]} – ${p.bulanKering[1]} bulan agar pembungaan serempak.`);}
  const sp=SLOPE[st.slope].p;
  if(sp>=2&&p.st>=4){sc-=sp===3?25:10;why.push(sp===3?"Lereng di atas 45%: sebaiknya tetap berhutan; budidaya perlu teras bangku.":"Lereng curam: perlu teras individu dan rorak.");}
  if(sp>=2&&p.st<=2){sc=Math.min(100,sc+5);why.push("Perakaran dalam membantu menahan lereng.");}
  if(sp===1&&p.st>=4)why.push("Lereng sedang: tanam mengikuti kontur.");
  const iz=izin(p);if(iz.t)why.push(iz.t);
  sc=Math.round(Math.max(0,Math.min(100,sc)));
  let v,c;
  if(iz.ok==="tidak"){v="Tidak diizinkan";c="x";}
  else if(sc>=80){v="Sangat cocok";c="a";}else if(sc>=60){v="Cocok";c="b";}else if(sc>=40){v="Marginal";c="c";}else{v="Tidak cocok";c="d";}
  if(iz.ok==="syarat"&&"abc".includes(c))v+=", bersyarat";
  return{p,sc,v,c,why,iz,est};
}
function kandidat(){
  const m=st.mode;
  return PL.filter(p=>m==="kebun"?p.tags.includes("kebun"):(p.tags.includes("hutan")||p.tags.includes("penaung")||p.tags.includes("mpts")))
    .map(nilai).sort((a,b)=>(a.c==="x")-(b.c==="x")||b.sc-a.sc||(a.p.kons!=="asli")-(b.p.kons!=="asli")||(a.p.kons==="invasif")-(b.p.kons==="invasif"));
}
const pilih=L=>L.filter(x=>x.c!=="x"&&x.sc>=60);

/* ---------- tampilan ---------- */
function seg(el,items,cur,fn){
  el.innerHTML=items.map(([k,n])=>`<button type="button" aria-pressed="${k===cur}" data-k="${esc(k)}">${esc(n)}</button>`).join("");
  el.onclick=e=>{const b=e.target.closest("button");if(b)fn(b.dataset.k);};
}
function controls(){
  const L=st.lok;
  seg($("sites"),LOK.map(s=>[s.id,s.nama]).concat([["titik","Titik lain"]]),L.id,k=>{
    if(k==="titik"){if(L.id!=="titik")titikBaru(L.lat,L.lon,"titik di sekitar "+L.nama);$("q").focus();return;}
    if(k!==L.id)pilihLokasi(LOK.find(s=>s.id===k));});
  $("custom").classList.toggle("hidden",L.id!=="titik");
  if(L.id==="titik"){$("lat").value=dec(L.lat,5);$("lon").value=dec(L.lon,5);}
  seg($("modes"),Object.entries(MODE),st.mode,k=>{st.mode=k;render();});
  $("ask").textContent=L.tanya||(st.mode==="kebun"?"Tanaman perkebunan apa yang cocok di bawah tegakan hutan di titik ini?":"Pohon hutan apa yang cocok ditambahkan ke kebun kopi di titik ini?");
  $("blkwrap").classList.toggle("hidden",!L.konservasi&&L.id!=="titik");
  const bl=Object.entries(BLOK).map(([k,b])=>[k,b.nama]);
  if(L.id==="titik")bl.unshift(["luar","Di luar kawasan konservasi"]);
  seg($("bloks"),bl,L.konservasi?st.blok:"luar",k=>{if(L.id==="titik")L.konservasi=k!=="luar";if(k!=="luar")st.blok=k;render();});
  $("blknote").textContent=L.konservasi?(st.blokFile?st.blokFile+" ":"")+BLOK[st.blok].ket:"Penilaian tidak dibatasi aturan blok.";
  const r=$("elev"),e=st.env;
  const lo=Math.floor(Math.min(e.gridMin??st.elev-200,st.elev)/10)*10,hi=Math.ceil(Math.max(e.gridMax??st.elev+200,st.elev)/10)*10;
  r.min=lo;r.max=hi;r.value=st.elev;
  $("elevv").textContent=fmt(st.elev)+" mdpl";
  seg($("slopes"),Object.entries(SLOPE).map(([k,s])=>[k,s.nm]),st.slope,k=>{st.slope=k;st.slopeUser=true;render();});
}
const LBL={ok:["ok","langsung"],snap:["snap","cuplikan"],no:["no","tidak tersedia"],wait:["wait","memuat"],none:["no","tidak tersedia"]};
function status(){
  const n={dem:"Ketinggian dan lereng",iklim:"Iklim",tanah:"Tanah",gbif:"Serangga"};
  $("status").innerHTML=Object.entries(n).map(([k,t])=>{const[c,w]=LBL[st.src[k]||"none"];return`<span class="${c}">${t}: ${w}</span>`;}).join("");
}
function tag(k){const s=st.src[k];return s==="ok"?`<span class="tag t-live">data langsung</span>`:s==="snap"?`<span class="tag t-est">cuplikan ${esc(st.lok.cuplikan.tanggal)}</span>`:"";}
function facts(){
  const L=st.lok,e=st.env,T=suhu(st.elev),R=hujanTahunan(),bk=bulanKering();
  $("kondt").textContent="Kondisi "+L.lengkap;
  const F=[];
  if(e.elev!=null)F.push(["Ketinggian titik",`${fmt(e.elev)} mdpl`,`Sekitar titik: ${fmt(e.gridMin)} – ${fmt(e.gridMax)} mdpl`,tag("dem")]);
  if(e.lereng!=null)F.push(["Kemiringan lereng",`± ${fmt(e.lereng)}%`,SLOPE[kelasLereng(e.lereng)].nm+"; diukur dari DEM 90 m",tag("dem")]);
  if(T!=null)F.push(["Suhu rata-rata",`${dec(T)} °C`,`Pada ${fmt(st.elev)} mdpl, dikoreksi dari grid NASA POWER`,tag("iklim")]);
  if(R!=null)F.push(["Curah hujan",`± ${fmt(R)} mm/thn`,`${bk} bulan kering (di bawah 60 mm), rata-rata 2001 – 2025`,tag("iklim")]);
  const t=e.tanah;
  if(t)F.push(["Tanah",t.wrb||"pH "+dec(t.phh2o),`pH ${dec(t.phh2o)}${t.clay!=null?", liat "+fmt(t.clay)+"%":""}${t.soc!=null?", C-organik "+fmt(t.soc)+" g/kg":""}; hasil model 250 m`,tag("tanah")]);
  else F.push(["Tanah",st.src.tanah==="wait"?"Memuat…":"Tidak tersedia",st.src.tanah==="wait"?"Menghubungi SoilGrids":`Layanan SoilGrids sedang dijeda. Lihat petanya di soilgrids.org`,""]);
  if(e.gbifTotal!=null)F.push(["Catatan serangga GBIF",fmt(e.gbifTotal),"Dalam radius 25 km",tag("gbif")]);
  (L.fakta||[]).forEach(f=>F.push([f.k,f.v,f.n||"",`<span class="tag t-src">bersumber</span>`]));
  if(!F.length)F.push(["Data",st.src.dem==="wait"?"Memuat…":"Belum ada","Menghubungi layanan data terbuka",""]);
  $("facts").innerHTML=F.map(([k,v,n,tg])=>`<div class="fact"><span>${esc(k)}</span><b>${esc(v)}</b><span>${esc(n)}</span> ${tg}</div>`).join("");
  rain();
}
function rain(){
  const m=st.env.hujanBulanan;if(!m){$("rain").innerHTML="";return;}
  const mm=m.map((v,i)=>v*HARI[i]),mx=Math.max(...mm,100),W=720,H=170,bw=W/12;
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Curah hujan bulanan rata-rata">`;
  const y60=H-24-(60/mx)*(H-46);
  mm.forEach((v,i)=>{const h=(v/mx)*(H-46),x=i*bw+6,y=H-24-h,dry=v<BULANKERING;
    s+=`<rect x="${x}" y="${y}" width="${bw-12}" height="${h}" rx="3" fill="${dry?"var(--ochre)":"var(--leaf)"}"/><text x="${x+(bw-12)/2}" y="${y-5}" text-anchor="middle" font-size="13" fill="currentColor">${fmt(v)}</text><text x="${x+(bw-12)/2}" y="${H-6}" text-anchor="middle" font-size="13" fill="currentColor">${BLN[i]}</text>`;});
  s+=`<line x1="0" x2="${W}" y1="${y60}" y2="${y60}" stroke="var(--ochre)" stroke-dasharray="4 5"/></svg>`;
  $("rain").innerHTML=`<h3>Hujan bulanan (mm)</h3><p class="lead2" style="margin:4px 0 0">Garis putus-putus 60 mm adalah batas bulan kering; batang cokelat menandai bulan kering.</p>`+s;
}
function list(Lr){
  const L=st.lok;
  $("rect").textContent=st.mode==="kebun"?"Tanaman perkebunan yang cocok":"Pohon hutan dan penaung untuk kebun kopi";
  $("recl").textContent=(st.mode==="kebun"
    ?`Dinilai untuk titik ${fmt(st.elev)} mdpl${L.konservasi?` di blok ${BLOK[st.blok].nama.toLowerCase()}`:""}. Tegakan ${L.tegakan.join(", ").toLowerCase()} yang ada menjadi naungannya.`
    :`Dinilai untuk titik ${fmt(st.elev)} mdpl. Kopi yang ada tetap di lapisan perdu; daftar ini mengisi lapisan di atasnya.`)+(suhu(st.elev)==null?" Data iklim belum termuat, jadi penilaian memakai perkiraan ketinggian saja.":"");
  const col={a:"var(--ok)",b:"var(--leaf)",c:"var(--ochre)",d:"var(--no)",x:"var(--no)"};
  $("list").innerHTML=Lr.map(x=>`<div class="row ${x.c==="x"?"x":""}">
<div class="nm"><b>${esc(x.p.nm)}</b><i>${esc(x.p.lt)} · ${esc(STR[x.p.st].nm.toLowerCase())}</i>${x.est||(x.p.ec&&x.p.ec.kerabat)?` <span class="tag t-est">${x.est?"perkiraan":"data kerabat"}</span>`:""}</div>
<div class="why">${esc(x.p.fn)}<div class="bar"><i style="width:${x.c==="x"?0:x.sc}%;background:${col[x.c]}"></i></div><ul>${x.why.map(w=>`<li>${esc(w)}</li>`).join("")}</ul></div>
<div class="vd v-${x.c}">${x.c==="x"?"":x.sc+"<br>"}${esc(x.v)}</div></div>`).join("");
}
function plan(Lr){
  const L=st.lok,P=pilih(Lr);
  const by=[1,2,3,4,5].map(i=>P.filter(x=>x.p.st===i).map(x=>x.p));
  if(st.mode==="kebun")by[1].unshift({nm:"Tegakan yang ada ("+L.tegakan.join(", ").toLowerCase()+")",jr:"dipertahankan"});
  else by[3].unshift({nm:"Kopi yang ada",jr:"2,5 × 2,5 m, dipertahankan"});
  $("polal").textContent=st.mode==="kebun"
    ?"Tegakan hutan tetap menjadi atap. Komoditas ditanam di celah dan di bawahnya, sehingga cahaya yang sampai ke kopi sekitar 30 – 50%, sesuai anjuran Kementan."
    :"Kebun kopi diubah bertahap: penaung sementara lebih dulu, lalu penaung tetap, lalu pohon kayu dan pohon asli di batas kebun dan lereng curam. Kementan menganjurkan 200 – 500 pohon kayu per hektare.";
  $("plan").innerHTML=[1,2,3,4,5].map(i=>`<div><b>${STR[i].nm} · ${STR[i].r}</b>${by[i-1].length?by[i-1].map(p=>`${esc(p.nm)}: ${esc(p.jr)}`).join("<br>"):`<span style="color:var(--mut)">Belum ada yang cocok pada setelan ini</span>`}</div>`).join("");
}
function serLi(i){
  const g=i.sci&&st.gbif[i.sci];
  const cnt=g?` <span class="cnt">${g.dekat==null?"–":fmt(g.dekat)} dekat · ${g.id==null?"–":fmt(g.id)} Indonesia</span>`:i.sci&&st.src.gbif==="wait"?` <span class="cnt">memuat…</span>`:"";
  const sci=i.sci?` (<a href="https://www.gbif.org/species/search?q=${encodeURIComponent(i.sci)}" target="_blank" rel="noopener"><i>${esc(i.sci)}</i></a>)`:"";
  return`<li>${esc(i.n)}${sci}${cnt}</li>`;
}
function bugs(Lr){
  const P=pilih(Lr),pests=new Set();
  P.forEach(x=>x.p.pe.forEach(a=>a.sci&&pests.add(a.sci)));
  const lebah=P.filter(x=>x.p.be.some(b=>/lebah|Apis|Tetragonula/i.test(b.n+(b.sci||"")))).length;
  $("bugsum").innerHTML=`<div><b>${P.length}</b>tanaman direkomendasikan</div><div><b style="color:var(--red)">${pests.size}</b>jenis hama yang perlu dipantau</div><div><b style="color:var(--teal)">${lebah}</b>tanaman yang membantu lebah</div>`;
  $("bugs").innerHTML=P.length?P.map(x=>`<div class="bug"><h3>${esc(x.p.nm)}</h3>
<div class="pest"><div class="h">Hama yang perlu diwaspadai</div><ul>${x.p.pe.map(serLi).join("")}</ul></div>
<div class="ben"><div class="h">Serangga yang ikut terbantu</div><ul>${x.p.be.map(serLi).join("")}</ul></div></div>`).join(""):`<p>Tidak ada tanaman yang lolos pada setelan ini.</p>`;
  const t=st.env.gbifTop;
  $("topbugs").innerHTML=t&&t.length?`<ol class="top">${t.map(x=>`<li><a href="https://www.gbif.org/species/${encodeURIComponent(x.key)}" target="_blank" rel="noopener"><i>${esc(x.sci)}</i></a>${x.nama?" · "+esc(x.nama):""} <span class="cnt">${esc([x.ordo,x.fam].filter(Boolean).join(", "))} · ${fmt(x.n)} catatan</span></li>`).join("")}</ol>`
    :`<p class="lead2">${st.src.gbif==="wait"?"Memuat dari GBIF…":"Daftar jenis dimuat langsung dari GBIF saat halaman dibuka di internet."}${st.env.gbifTotal!=null?` Jumlah catatan serangga dalam 25 km: ${fmt(st.env.gbifTotal)}.`:""}</p>`;
}
function rules(){
  const L=st.lok;
  if(!L.konservasi){$("rulesbox").innerHTML=`<p class="lead2">Titik ini dinilai sebagai lahan budidaya, jadi penilaian tidak dibatasi blok kawasan. Bila kebun berada di kawasan hutan negara (Perhutani atau hutan lindung), skema perhutanan sosial berlaku dan pilihan jenis perlu disesuaikan dengan izinnya.</p>`;return;}
  $("rulesbox").innerHTML=`<p class="lead2">Di kawasan pelestarian alam, kecocokan iklim saja belum cukup. Alat ini menyaring tiap tanaman menurut blok yang dipilih.</p>
<div class="rules">${Object.entries(BLOK).map(([k,b])=>`<div class="rule ${k===st.blok?"on":""}"><h3>${esc(b.nama)}</h3><p style="margin-top:6px">${esc(b.ket)}</p></div>`).join("")}</div>
<div class="warn"><b>Yang belum terverifikasi.</b> Batas blok tidak tersedia sebagai data terbuka, jadi pilih blok secara manual atau simpan berkas batas blok di <code>data/blok-djuanda.geojson</code>. Kemitraan di blok pemanfaatan taman hutan raya disebut dalam Permen LHK P.83/2016 Pasal 43, yang sudah diganti Permen LHK No. 9 Tahun 2021. Cocokkan dengan pengelola kawasan sebelum dipakai untuk keputusan.</div>`;
}
function sumber(){
  $("dstab").innerHTML=`<tr><th>Layanan</th><th>Dipakai untuk</th><th>Lisensi</th><th>Batas</th></tr>`+SUM.layanan.map(s=>`<tr><td><a href="${esc(s.u)}" target="_blank" rel="noopener">${esc(s.nama)}</a><br><span class="cnt">${esc(s.data)}</span></td><td>${esc(s.isi)}</td><td>${esc(s.lisensi)}</td><td>${esc(s.batas)}</td></tr>`).join("");
  $("noapi").innerHTML=SUM.tanpaAPI.map(s=>`<li><b>${esc(s.nama)}.</b> ${esc(s.ket)}</li>`).join("");
  $("srcs").innerHTML=Object.values(SUM.pustaka).map(s=>`<li>${esc(s.t)}${s.u?` <a href="${esc(s.u)}" target="_blank" rel="noopener">Buka sumber</a>`:""}</li>`).join("");
}

/* ---------- penampang lanskap ---------- */
const svg=$("scape");
function draw(){
  if(!st.lok)return;
  const L=st.lok,P=pilih(kandidat());
  const W=svg.clientWidth||700,H=svg.clientHeight||440;
  svg.setAttribute("viewBox",`0 0 ${W} ${H}`);
  const gy=H-58,mpx=(gy-120)/42,drop={sangat:120,curam:90,sedang:50,landai:12}[st.slope];
  const ground=x=>gy-30+drop*(x/W-0.5)-6*Math.sin(x/90);
  const items=[];
  if(st.mode==="kebun")L.tegakan.forEach((n,i)=>items.push({nm:n,st:i===2?1:2,h:i===2?38:24,f:i===0&&/pinus/i.test(n)?"pinus":"tinggi",old:true}));
  else items.push({nm:L.tegakan[0]||"Kopi",st:4,h:3,f:"kopi",old:true},{nm:"",st:4,h:3,f:"kopi",old:true,nolab:true});
  const room=W<560?5:8;
  [...P].sort((a,b)=>b.sc-a.sc).slice(0,Math.max(0,room-items.length)).forEach(x=>items.push({nm:x.p.nm,st:x.p.st,h:x.p.h,f:x.p.f}));
  const tall=items.filter(i=>i.st<=2),low=items.filter(i=>i.st>2),seq=[];
  while(tall.length||low.length){if(tall.length)seq.push(tall.shift());if(low.length)seq.push(low.shift());if(low.length&&!tall.length)seq.push(low.shift());}
  const step=(W-70)/Math.max(seq.length,1);
  let s=`<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f6a47"/><stop offset="1" stop-color="#0d2c1f"/></linearGradient><linearGradient id="soil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a5326"/><stop offset="1" stop-color="#3e2a14"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  s+=`<path d="M0 ${gy-120} Q ${W*0.25} ${gy-200} ${W*0.5} ${gy-140} T ${W} ${gy-170} V ${H} H 0 Z" fill="#2c7a52" opacity=".35"/><path d="M0 ${gy-60} Q ${W*0.3} ${gy-120} ${W*0.6} ${gy-70} T ${W} ${gy-90} V ${H} H 0 Z" fill="#23704a" opacity=".45"/>`;
  [[30,"Pohon tinggi"],[15,"Kanopi"],[5,"Tajuk tengah"]].forEach(([m,t])=>{const y=gy-m*mpx;s+=`<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="#cfe3d6" stroke-opacity=".18" stroke-dasharray="4 6"/><text x="8" y="${y-6}" fill="#cfe3d6" fill-opacity=".7" font-size="13" font-family="Source Sans 3,sans-serif">${t} ${m} m</text>`;});
  let gp=`M0 ${H} L0 ${ground(0)}`,gl=`M0 ${ground(0)}`;for(let x=0;x<=W;x+=10){gp+=` L${x} ${ground(x).toFixed(1)}`;gl+=` L${x} ${ground(x).toFixed(1)}`;}
  s+=`<path d="${gp} L${W} ${H} Z" fill="url(#soil)"/><path d="${gl}" fill="none" stroke="#5aa86e" stroke-width="5"/>`;
  const labs=[];
  seq.forEach((it,i)=>{const x=45+step*(i+0.5),y=ground(x),hp=Math.max(it.h*mpx,14);s+=glyph(it.f,x,y,hp,it.old);if(!it.nolab)labs.push({x,y:it.st<=2?y-hp-8:y-hp-10-(i%4===1?20:0),t:it.nm,old:it.old});});
  labs.forEach(l=>{s+=`<text x="${l.x}" y="${Math.max(16,l.y)}" text-anchor="middle" fill="${l.old?"#cfe3d6":"#fff"}" font-size="14" font-weight="700" font-family="Source Sans 3,sans-serif" paint-order="stroke" stroke="#0d2c1f" stroke-width="4">${esc(l.t)}${l.old?" (ada)":""}</text>`;});
  s+=`<text x="${W-10}" y="${H-14}" text-anchor="end" fill="#f2e3c6" font-size="14" font-family="Source Sans 3,sans-serif">${esc(L.nama)} · ${fmt(st.elev)} mdpl · ${esc(SLOPE[st.slope].nm.toLowerCase())}</text>`;
  svg.innerHTML=s;
  $("scapecap").textContent=P.length?`Penampang skematis: ${P.length} tanaman yang lolos penilaian, disusun menurut strata tajuk. Tinggi tanaman mengikuti skala meter di sisi kiri.`:"Tidak ada tanaman yang lolos penilaian pada setelan ini.";
}
function glyph(f,x,y,h,old){
  let g=`<g opacity="${old?0.55:1}"><ellipse cx="${x+h*0.12}" cy="${y+4}" rx="${Math.max(10,h*0.22)}" ry="4" fill="#000" opacity=".25"/>`;
  if(f==="pinus"){g+=`<rect x="${x-3}" y="${y-h}" width="6" height="${h}" fill="#5b3b1d"/>`;for(let k=0;k<4;k++){const yy=y-h+k*h*0.17,w=h*(0.1+k*0.05);g+=`<path d="M${x} ${yy} L${x-w} ${yy+h*0.22} L${x+w} ${yy+h*0.22} Z" fill="${k%2?"#2b6a3f":"#235a35"}"/>`;}}
  else if(f==="tinggi"||f==="bulat"){const rx=f==="tinggi"?h*0.2:h*0.32,ry=h*0.3,cy=y-h+ry;
    g+=`<rect x="${x-Math.max(2,h*0.025)}" y="${cy}" width="${Math.max(4,h*0.05)}" height="${y-cy}" fill="#5b3b1d"/><ellipse cx="${x}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#3f8a55"/><path d="M${x+rx} ${cy} A ${rx} ${ry} 0 0 1 ${x-rx*0.3} ${cy+ry*0.95} Q ${x+rx*0.3} ${cy+ry*0.2} ${x+rx} ${cy} Z" fill="#2b6a3f"/><ellipse cx="${x-rx*0.35}" cy="${cy-ry*0.4}" rx="${rx*0.3}" ry="${ry*0.22}" fill="#7fc28a" opacity=".7"/>`;}
  else if(f==="palem"){g+=`<path d="M${x-3} ${y} Q ${x+4} ${y-h*0.5} ${x} ${y-h*0.82} L${x+4} ${y-h*0.82} Q ${x+8} ${y-h*0.5} ${x+3} ${y} Z" fill="#4a3220"/>`;const cx=x+2,cy=y-h*0.82;
    [-150,-120,-90,-60,-30,-170,-10].forEach((a,i)=>{const r=h*0.3,ex=cx+r*Math.cos(a*Math.PI/180),ey=cy+r*Math.sin(a*Math.PI/180)+r*0.35;g+=`<path d="M${cx} ${cy} Q ${(cx+ex)/2} ${Math.min(cy,ey)-r*0.25} ${ex} ${ey}" stroke="${i%2?"#3f8a55":"#5aa86e"}" stroke-width="5" fill="none" stroke-linecap="round"/>`;});}
  else if(f==="kopi"){const r=Math.max(9,h*0.42);for(let k=-1;k<=1;k++){const bx=x+k*r*1.6;g+=`<rect x="${bx-1.5}" y="${y-r}" width="3" height="${r}" fill="#5b3b1d"/><ellipse cx="${bx}" cy="${y-r*1.2}" rx="${r}" ry="${r*0.9}" fill="#2f7a46"/><ellipse cx="${bx+r*0.3}" cy="${y-r*0.9}" rx="${r*0.6}" ry="${r*0.5}" fill="#245f37"/>`;for(let c=0;c<3;c++)g+=`<circle cx="${bx-r*0.4+c*r*0.4}" cy="${y-r*(0.8+0.25*(c%2))}" r="2.6" fill="#d9473b"/>`;}}
  else if(f==="rumpun"){for(let k=-4;k<=4;k++){const ex=x+k*h*0.12,ey=y-h*(0.7+0.3*Math.cos(k/2));g+=`<path d="M${x+k*2} ${y} Q ${x+k*h*0.05} ${(y+ey)/2} ${ex} ${ey}" stroke="${k%2?"#5aa86e":"#3f8a55"}" stroke-width="5" fill="none" stroke-linecap="round"/>`;}}
  return g+"</g>";
}

/* ---------- peta dan batas blok ---------- */
let map=null,mark=null,blokLayer=null,blokGeo=null;
function siapkanPeta(){
  if(typeof window.L==="undefined"||!window.L.map){$("map").classList.add("hidden");$("mapnote").textContent="Peta tidak dapat dimuat di sini. Pilih titik lain lewat pencarian nama tempat atau koordinat.";return;}
  map=window.L.map("map",{scrollWheelZoom:false});
  window.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:18,attribution:'© <a href="https://www.openstreetmap.org/copyright">kontributor OpenStreetMap</a>'}).addTo(map);
  map.on("click",e=>titikBaru(e.latlng.lat,e.latlng.lng));
}
function petaKe(L){if(!map)return;const ll=[L.lat,L.lon];if(mark)mark.setLatLng(ll);else mark=window.L.marker(ll).addTo(map);map.setView(ll,L.id==="cikajang"?12:14);}
function diDalam(pt,ring){let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const[xi,yi]=ring[i],[xj,yj]=ring[j];if((yi>pt[1])!==(yj>pt[1])&&pt[0]<(xj-xi)*(pt[1]-yi)/(yj-yi)+xi)c=!c;}return c;}
function blokDi(lat,lon){
  if(!blokGeo)return null;const pt=[lon,lat];
  for(const f of blokGeo.features||[]){const g=f.geometry;if(!g)continue;const polys=g.type==="Polygon"?[g.coordinates]:g.type==="MultiPolygon"?g.coordinates:[];
    for(const p of polys)if(diDalam(pt,p[0])&&!p.slice(1).some(h=>diDalam(pt,h)))return String((f.properties||{}).blok||"").toLowerCase();}
  return null;
}
async function muatBlok(L){
  st.blokFile="";
  const path=L.blokGeojson||(L.id==="titik"?"data/blok-djuanda.geojson":null);
  if(!path)return;
  try{if(!blokGeo)blokGeo=await getJSON(path,5000);}catch(e){blokGeo=null;return;}
  if(map&&!blokLayer)blokLayer=window.L.geoJSON(blokGeo,{style:{color:"#f2c14e",weight:2,fillOpacity:0.08}}).bindTooltip(l=>String((l.feature.properties||{}).blok||"")).addTo(map);
  const b=blokDi(L.lat,L.lon);
  if(b&&BLOK[b]){st.blok=b;if(L.id==="titik")L.konservasi=true;st.blokFile=`Menurut berkas batas blok, titik ini berada di blok ${BLOK[b].nama.toLowerCase()}.`;render();}
}

/* ---------- pencarian tempat ---------- */
let lastQ=0;
$("findf").addEventListener("submit",async e=>{
  e.preventDefault();const q=$("q").value.trim();if(!q)return;
  if(Date.now()-lastQ<1100)return;lastQ=Date.now();
  $("hits").innerHTML=`<li style="color:#cfe3d6;font-size:15px">Mencari…</li>`;
  try{
    const r=await getJSON(`https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=id&limit=5&q=${encodeURIComponent(q)}`,10000);
    $("hits").innerHTML=r.length?r.map((h,i)=>`<li><button type="button" data-i="${i}">${esc(h.display_name)}</button></li>`).join(""):`<li style="color:#cfe3d6;font-size:15px">Tidak ditemukan. Coba nama desa atau kecamatan.</li>`;
    $("hits").onclick=ev=>{const b=ev.target.closest("button");if(!b)return;const h=r[+b.dataset.i];$("hits").innerHTML="";titikBaru(+h.lat,+h.lon,h.display_name.split(",").slice(0,3).join(","));};
  }catch(err){$("hits").innerHTML=`<li style="color:#cfe3d6;font-size:15px">Pencarian tidak dapat dihubungi. Isi koordinat di bawah.</li>`;}
});
$("coordf").addEventListener("submit",e=>{
  e.preventDefault();const a=parseFloat($("lat").value.replace(",",".")),b=parseFloat($("lon").value.replace(",","."));
  if(isFinite(a)&&isFinite(b)&&Math.abs(a)<=90&&Math.abs(b)<=180)titikBaru(a,b);
});
$("elev").addEventListener("input",e=>{st.elev=+e.target.value;$("elevv").textContent=fmt(st.elev)+" mdpl";facts();const Lr=kandidat();list(Lr);plan(Lr);bugs(Lr);draw();});

function render(){if(!st.lok)return;controls();status();facts();const Lr=kandidat();list(Lr);plan(Lr);bugs(Lr);rules();draw();}

function dariHash(){
  const h=decodeURIComponent(location.hash.slice(1));
  const m=h.match(/^titik=(-?[\d.]+),(-?[\d.]+)$/);
  if(m)return()=>titikBaru(+m[1],+m[2]);
  const L=LOK.find(x=>x.id===h)||LOK[0];return()=>pilihLokasi(L);
}
window.addEventListener("hashchange",()=>{const cur=st.lok&&(st.lok.id==="titik"?`#titik=${st.lok.lat.toFixed(5)},${st.lok.lon.toFixed(5)}`:"#"+st.lok.id);if(location.hash!==cur)dariHash()();});

async function mulai(){
  try{
    const [a,b,c]=await Promise.all(["data/tanaman.json","data/lokasi.json","data/sumber.json"].map(u=>getJSON(u,10000)));
    PL=a.tanaman;LOK=b.lokasi;SUM=c;
  }catch(e){document.querySelector("main").insertAdjacentHTML("afterbegin",`<p class="band warn">Berkas data tidak dapat dibaca (${esc(e.message)}). Buka halaman lewat server web, bukan langsung dari berkas.</p>`);return;}
  sumber();siapkanPeta();dariHash()();
  if(typeof ResizeObserver!=="undefined")new ResizeObserver(()=>draw()).observe(svg);
}
mulai();
})();
