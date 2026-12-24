/* Kesesuaian agroforestri, informasiserangga.com
   Data tanaman dan sumber ada di folder data/. Layanan terbuka dipanggil langsung dari peramban. */
(function(){
"use strict";
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=n=>Math.round(n).toLocaleString("id-ID");
const dec=(n,d=1)=>Number(n).toFixed(d).replace(".",",");
const num=s=>{const v=parseFloat(String(s).trim().replace(",","."));return isFinite(v)?v:null;};
const HARI=[31,28,31,30,31,30,31,31,30,31,30,31];
const BLN=["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
const BULANKERING=60; // mm per bulan, batas bulan kering Schmidt-Ferguson
const LAPSE=0.006;    // °C per meter

const ARAH={hutan:"Hutan, akan ditanami tanaman perkebunan",kebun:"Kebun, akan dijadikan agroforestri"};
const SLOPE={landai:{nm:"Landai, di bawah 8%",p:0},sedang:{nm:"Sedang, 8 – 25%",p:1},curam:{nm:"Curam, 25 – 45%",p:2},sangat:{nm:"Sangat curam, di atas 45%",p:3}};
const kelasLereng=pct=>pct<8?"landai":pct<25?"sedang":pct<45?"curam":"sangat";
const STR=[null,{nm:"Pohon tinggi",r:"lebih dari 30 m"},{nm:"Kanopi",r:"15 – 30 m"},{nm:"Tajuk tengah",r:"5 – 15 m"},{nm:"Perdu",r:"1 – 5 m"},{nm:"Lantai",r:"di bawah 2 m"}];
const JENIS={kebun:"Tanaman perkebunan",penaung:"Penaung dan penambat nitrogen",hutan:"Pohon hutan"};
const WC={10:"pohon",20:"semak",30:"rumput",40:"lahan pertanian",50:"bangunan",60:"lahan terbuka",70:"salju",80:"air",90:"lahan basah",95:"mangrove",100:"lumut"};
const UMUM={
  _hutan:{id:"_hutan",nm:"Tegakan hutan, jenis belum diketahui",pendek:"Tegakan hutan",st:1,h:28,f:"tinggi",teduh:null,jenis:"hutan"},
  _kebun:{id:"_kebun",nm:"Tanaman kebun, jenis belum diketahui",pendek:"Tanaman kebun",st:4,h:2.5,f:"perdu",teduh:null,jenis:"kebun"}
};

let PL=[],SUM={};
const st={lok:null,arah:"kebun",arahUser:false,ada:["_kebun"],adaUser:false,man:{elev:null,lereng:null},env:{},src:{},gbif:{},req:0,semua:false};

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
/* cadangan bila Open-Meteo tidak menjawab: ubin ketinggian Terrarium (AWS Terrain Tiles, z12 ± 38 m) */
async function ambilDEMcadangan(lat,lon,r){
  const Z=12,n=Math.pow(2,Z),tiles={};
  const px=(a,b)=>{const x=(b+180)/360*n*256,lr=a*Math.PI/180,y=(1-Math.log(Math.tan(lr)+1/Math.cos(lr))/Math.PI)/2*n*256;return[x,y];};
  const ubin=async(tx,ty)=>{const k=tx+"/"+ty;if(!tiles[k])tiles[k]=(async()=>{
    const ac=new AbortController(),t=setTimeout(()=>ac.abort(),15000);
    try{const res=await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${tx}/${ty}.png`,{signal:ac.signal});if(!res.ok)throw new Error("HTTP "+res.status);
      const bmp=await createImageBitmap(await res.blob()),cv=document.createElement("canvas");cv.width=cv.height=256;const g=cv.getContext("2d",{willReadFrequently:true});g.drawImage(bmp,0,0);return g.getImageData(0,0,256,256).data;}
    finally{clearTimeout(t);}})();return tiles[k];};
  const tinggi=async(a,b)=>{const[x,y]=px(a,b),tx=Math.floor(x/256),ty=Math.floor(y/256),d=await ubin(tx,ty),i=((Math.floor(y)-ty*256)*256+(Math.floor(x)-tx*256))*4;return d[i]*256+d[i+1]+d[i+2]/256-32768;};
  const g=[];for(let i=0;i<7;i++)for(let j=0;j<7;j++)g.push([lat-r+i*r/3,lon-r+j*r/3]);
  const d=0.001,pt=[[lat,lon],[lat+d,lon],[lat-d,lon],[lat,lon+d],[lat,lon-d]];
  const e=await Promise.all(g.concat(pt).map(([a,b])=>tinggi(a,b)));
  const gg=e.slice(0,49).filter(v=>v>-100),[c,nn,s,ea,w]=e.slice(49);
  const my=2*d*111320,mx=2*d*111320*Math.cos(lat*Math.PI/180);
  return{elev:c,gridMin:Math.min(...gg),gridMax:Math.max(...gg),lereng:Math.hypot((ea-w)/mx,(nn-s)/my)*100,cadangan:true};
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
/* tutupan lahan ESA WorldCover 2021 (10 m) lewat Microsoft Planetary Computer: 9 titik dalam ± 130 m */
function petakWC(lat,lon){
  const a=Math.floor(lat/3)*3,b=Math.floor(lon/3)*3;
  return `ESA_WorldCover_10m_2021_v200_${a<0?"S":"N"}${String(Math.abs(a)).padStart(2,"0")}${b<0?"W":"E"}${String(Math.abs(b)).padStart(3,"0")}`;
}
async function ambilTutupan(lat,lon){
  const d=0.0012,pts=[];
  for(const i of[-1,0,1])for(const j of[-1,0,1])pts.push([lat+i*d,lon+j*d]);
  const v=await pool(pts,3,async([a,b])=>{
    const j=await getJSON(`https://planetarycomputer.microsoft.com/api/data/v1/item/point/${b.toFixed(5)},${a.toFixed(5)}?collection=esa-worldcover&item=${petakWC(a,b)}&assets=map`,12000);
    const x=j.values&&j.values[0];return x==null?null:Math.round(x);
  });
  const ok=v.filter(x=>x!=null&&x>0);if(!ok.length)throw new Error("data tutupan kosong");
  const n={};ok.forEach(x=>{n[x]=(n[x]||0)+1;});
  const urut=Object.entries(n).sort((p,q)=>q[1]-p[1]).map(([k,c])=>({k:+k,c}));
  return{total:ok.length,urut,pohon:(n[10]||0)/ok.length,bangunan:(n[50]||0)/ok.length};
}
/* kawasan lindung dari WDPA (UNEP-WCMC dan IUCN) */
async function ambilKawasan(lat,lon){
  const base="https://data-gis.unep-wcmc.org/server/rest/services/ProtectedSites/The_World_Database_of_Protected_Areas/MapServer/1/query";
  const q=extra=>`${base}?geometry=${lon.toFixed(5)},${lat.toFixed(5)}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=name,desig,desig_eng,iucn_cat,status,mang_auth&returnGeometry=false${extra}&f=json`;
  const baca=j=>{if(!j||j.error||!Array.isArray(j.features))throw new Error("WDPA tidak menjawab");return j.features.map(f=>f.attributes||{}).filter(a=>a.name);};
  /* WDPA kadang memuat catatan ganda untuk satu kawasan (pengelola sama, nama lain); simpan satu per pengelola, yang berkategori IUCN didahulukan */
  const unik=a=>{const ada=x=>x&&!/not reported|not applicable/i.test(x);a=a.slice().sort((x,y)=>(ada(y.iucn_cat)?1:0)-(ada(x.iucn_cat)?1:0));const lihat=new Set();return a.filter(x=>{const k=(ada(x.mang_auth)?x.mang_auth:x.name).toLowerCase().replace(/\s+/g," ").trim();if(lihat.has(k))return false;lihat.add(k);return true;});};
  const di=unik(baca(await getJSON(q(""),15000)));
  let dekat=[];
  if(!di.length){try{dekat=unik(baca(await getJSON(q("&distance=3000&units=esriSRUnit_Meter"),15000)));}catch(e){}}
  return{di,dekat};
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
const E=()=>st.man.elev!=null?st.man.elev:st.env.elev!=null?Math.round(st.env.elev):null;
const S=()=>st.man.lereng!=null?st.man.lereng:st.env.lereng!=null?st.env.lereng:null;
const kelasS=()=>S()==null?null:kelasLereng(S());
function hujanTahunan(){const m=st.env.hujanBulanan;return m?m.reduce((a,v,i)=>a+v*HARI[i],0):null;}
function bulanKering(){const m=st.env.hujanBulanan;return m?m.filter((v,i)=>v*HARI[i]<BULANKERING).length:null;}
function suhu(h){const e=st.env;return e.tGrid==null||h==null?null:e.tGrid+LAPSE*(e.elevGrid-h);}
const diKawasan=()=>!!(st.env.kawasan&&st.env.kawasan.di.length);
const tanaman=id=>UMUM[id]||PL.find(p=>p.id===id);
const adaList=()=>st.ada.map(tanaman).filter(Boolean);
const adaAwal=a=>a==="hutan"?["_hutan"]:["_kebun"];

async function muatLangsung(){
  const L=st.lok,id=++st.req;
  ["dem","iklim","tanah","tutupan","kawasan","gbif"].forEach(k=>{st.src[k]="wait";});status();
  const job=(k,p,ok)=>p.then(v=>{if(id!==st.req)return;ok(v);st.src[k]="ok";}).catch(()=>{if(id!==st.req)return;st.src[k]="no";}).finally(()=>{if(id===st.req)render();});
  await Promise.all([
    job("dem",ambilDEM(L.lat,L.lon,0.02).catch(()=>ambilDEMcadangan(L.lat,L.lon,0.02)),v=>Object.assign(st.env,v)),
    job("iklim",ambilIklim(L.lat,L.lon),v=>Object.assign(st.env,v)),
    job("tanah",ambilTanah(L.lat,L.lon),v=>{st.env.tanah=v;}),
    job("tutupan",ambilTutupan(L.lat,L.lon),v=>{st.env.tutupan=v;if(!st.arahUser)aturArah(v.pohon>=0.5?"hutan":"kebun");}),
    job("kawasan",ambilKawasan(L.lat,L.lon),v=>{st.env.kawasan=v;}),
    job("gbif",ambilGBIF(L.lat,L.lon),v=>{st.env.gbifTotal=v.total;st.env.gbifTop=v.top;})
  ]);
  if(id!==st.req)return;
  if(st.src.dem==="no"&&st.man.elev==null){$("manual").open=true;}
  const names=[...new Set(pilih(kandidat()).flatMap(x=>x.p.pe.concat(x.p.be)).map(i=>i.sci).filter(Boolean))];
  try{await hitungSerangga(names);}catch(e){}
  if(id===st.req)bugs(kandidat());
}
function aturArah(a){if(st.arah===a)return;st.arah=a;if(!st.adaUser)st.ada=adaAwal(a);}

let lastQ=0;
async function namaTempat(L){
  if(Date.now()-lastQ<1100)await new Promise(r=>setTimeout(r,1100));
  lastQ=Date.now();
  try{
    const j=await getJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&accept-language=id&lat=${L.lat.toFixed(5)}&lon=${L.lon.toFixed(5)}`,10000);
    const a=j.address||{},bag=[a.village||a.suburb||a.hamlet,a.city_district||a.municipality||a.county,a.city||a.regency||a.state_district,a.state].filter(Boolean);
    if(st.lok===L&&bag.length){L.lengkap=[...new Set(bag)].slice(0,3).join(", ");render();}
  }catch(e){}
}
function titikBaru(lat,lon,nama,opt={}){
  st.lok={lat,lon,lengkap:nama||`titik ${dec(lat,4)}, ${dec(lon,4)}`,manual:!!opt.manual};
  st.env={};st.src={};st.gbif={};st.arahUser=false;st.semua=false;st.man={elev:null,lereng:null};st.proyeksi=null;
  if(!opt.dariHash)st.hashEx={};
  $("melev").value="";$("mslope").value="";
  if(!st.adaUser)st.ada=adaAwal(st.arah);
  $("hasil").classList.remove("hidden");
  render();petaKe(st.lok);muatLangsung();
  if(!nama)namaTempat(st.lok);
}

/* ---------- penilaian ---------- */
function ramp(v,a,b,c,d){if(v==null||a==null)return null;if(v<a||v>d)return 0;if(v<b)return(v-a)/(b-a);if(v<=c)return 1;return(d-v)/(d-c);}
function rentang(v,a,b,oa,ob,soft){if(v>=oa&&v<=ob)return 100;if(v>=a&&v<=b){const d=v<oa?(oa-v)/Math.max(oa-a,1):(v-ob)/Math.max(b-ob,1);return 100-30*d;}const d=v<a?a-v:v-b;return Math.max(0,70-70*d/soft);}
const sebut=A=>{const n=A.map(a=>(a.pendek||a.nm).toLowerCase());return n.length<2?n.join(""):n.slice(0,-1).join(", ")+" dan "+n[n.length-1];};
const kapital=s=>s.replace(/^./,c=>c.toUpperCase());

/* cahaya: tanaman di bawah tajuk yang ada harus tahan naungan; pohon di atas diperiksa terhadap tanaman di bawahnya */
function cahaya(p){
  const A=adaList();if(!A.length)return{f:1,why:[]};
  const top=Math.min(...A.map(a=>a.st)),why=[];let f=1;
  if(p.st>top){
    const t=p.teduh,atap=sebut(A.filter(a=>a.st<p.st));
    if(t==null)why.push(`Akan tumbuh di bawah ${atap}; kebutuhan cahayanya belum tercatat di EcoCrop.`);
    else if(t>=3)why.push(`Akan tumbuh di bawah ${atap}; tahan ${t===4?"naungan berat":"naungan ringan"} menurut EcoCrop${p.teduhOpt>=3?" dan tumbuh terbaik bila ternaungi":""}.`);
    else if(t===2){f=0.75;why.push(`Menurut EcoCrop hanya tahan teduh setara langit berawan, jadi tanam di celah tajuk ${atap}.`);}
    else{f=0.45;why.push(`Menurut EcoCrop butuh cahaya penuh, jadi di bawah ${atap} hanya cocok di bukaan tajuk atau batas lahan.`);}
  }else{
    const bawah=A.filter(a=>a.st>p.st),silau=bawah.filter(a=>a.teduh!=null&&a.teduh<=1);
    if(silau.length){f=0.8;why.push(`${kapital(sebut(silau))} butuh cahaya penuh menurut EcoCrop, jadi pohon ini lebih baik di batas lahan dengan jarak lebar.`);}
    else if(bawah.length)why.push(`Menaungi ${sebut(bawah)} yang sudah ada${bawah.some(a=>a.teduh>=3)?", yang tahan naungan":""}.`);
    const sama=A.filter(a=>a.st===p.st);
    if(sama.length){f*=0.9;why.push(`Berada di lapisan tajuk yang sama dengan ${sebut(sama)}; tanam di celah atau batas.`);}
  }
  return{f,why};
}
function nilai(p){
  const h=E(),T=suhu(h),R=hujanTahunan(),why=[];let sc,est=false;
  const rg=a=>`${fmt(a[1])} – ${fmt(a[2])}`;
  if(h==null)return{p,sc:null,v:st.src.dem==="no"?"Ketinggian belum ada":"Menunggu ketinggian",c:"w",why:[],est};
  if(p.ec){
    if(T==null||R==null)return{p,sc:null,v:st.src.iklim==="no"?"Data iklim tidak tersedia":"Menunggu data iklim",c:"w",why:[],est};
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
  if(p.lokal){const[a,b]=p.lokal.el;if(h<a||h>b){const d=h<a?a-h:h-b;sc*=Math.max(0,1-d/500);why.push(`Di luar anjuran ${p.lokal.ket.split(":")[0]} untuk ${p.nm.toLowerCase()}, ${fmt(a)} – ${fmt(b)} mdpl.`);}}
  if(p.bulanKering){const bk=bulanKering();if(bk!=null&&(bk<p.bulanKering[0]||bk>p.bulanKering[1]))why.push(`${bk} bulan kering per tahun; Kementan menganjurkan ${p.bulanKering[0]} – ${p.bulanKering[1]} bulan untuk ${p.nm.toLowerCase()} agar pembungaan serempak.`);}
  const kc=cahaya(p);sc*=kc.f;why.push(...kc.why);
  const ks=kelasS();
  if(ks){const sp=SLOPE[ks].p;
    if(sp>=2&&p.st>=4){sc-=sp===3?25:10;why.push(sp===3?"Lereng di atas 45%: sebaiknya tetap berhutan; budidaya perlu teras bangku.":"Lereng curam: perlu teras individu dan rorak.");}
    if(sp>=2&&p.st<=2){sc=Math.min(100,sc+5);why.push("Perakaran dalam membantu menahan lereng.");}
    if(sp===1&&p.st>=4)why.push("Lereng sedang: tanam mengikuti kontur.");}
  let tolak=false;
  if(diKawasan()){
    if(p.kons==="invasif"){tolak=true;why.push("Jenis asing yang dapat menyebar; tidak dianjurkan di kawasan lindung.");}
    else if(p.kons==="eksotik")why.push("Jenis asing; di kawasan lindung perlu persetujuan pengelola.");
  }else if(p.kons==="invasif")why.push("Jenis asing yang dapat menyebar: tanam terkendali dan jauh dari batas hutan.");
  sc=Math.round(Math.max(0,Math.min(100,sc)));
  let v,c;
  if(tolak){v="Tidak dianjurkan di kawasan lindung";c="x";}
  else if(sc>=80){v="Sangat cocok";c="a";}else if(sc>=60){v="Cocok";c="b";}else if(sc>=40){v="Marginal";c="c";}else{v="Tidak cocok";c="d";}
  return{p,sc,v,c,why,est};
}
function kandidat(){
  const ada=new Set(st.ada),A=adaList(),top=A.length?Math.min(...A.map(a=>a.st)):9;
  const ok=p=>st.arah==="hutan"?p.jenis==="kebun":(p.jenis!=="kebun"||p.tags.includes("mpts")||p.st>top);
  const rank={a:0,b:0,c:0,d:0,w:1,x:2};
  return PL.filter(p=>!ada.has(p.id)&&ok(p)).map(nilai)
    .sort((a,b)=>rank[a.c]-rank[b.c]||(b.sc||0)-(a.sc||0)||(a.p.kons!=="asli")-(b.p.kons!=="asli")||(a.p.kons==="invasif")-(b.p.kons==="invasif"));
}
const pilih=L=>L.filter(x=>"ab".includes(x.c));

/* ---------- tampilan ---------- */
function seg(el,items,cur,fn){
  el.innerHTML=items.map(([k,n])=>`<button type="button" aria-pressed="${k===cur}" data-k="${esc(k)}">${esc(n)}</button>`).join("");
  el.onclick=e=>{const b=e.target.closest("button");if(b)fn(b.dataset.k);};
}
function controls(){
  const L=st.lok;
  $("lahanwrap").classList.toggle("hidden",!L);$("adawrap").classList.toggle("hidden",!L);
  if(!L)return;
  $("lat").placeholder="Lintang: "+dec(L.lat,5);$("lon").placeholder="Bujur: "+dec(L.lon,5);
  $("melev").placeholder=st.env.elev!=null?`Ketinggian: ${fmt(st.env.elev)} mdpl`:"Ketinggian, mdpl";
  $("mslope").placeholder=st.env.lereng!=null?`Kemiringan: ${fmt(st.env.lereng)}%`:"Kemiringan, %";
  $("mannote").textContent=st.src.dem==="no"&&st.man.elev==null
    ?"Ketinggian dan kemiringan belum terbaca otomatis. Isi angka yang diketahui agar penilaian bisa berjalan."
    :"Bila angka otomatis berbeda dari kondisi lapangan, isi angka yang diketahui. Kotak yang dikosongkan tetap memakai angka otomatis.";
  const t=st.env.tutupan;
  let det;
  if(st.src.tutupan==="wait")det="Membaca tutupan lahan dari ESA WorldCover…";
  else if(t){
    const bag=t.urut.slice(0,3).map(x=>`${WC[x.k]||"kelas "+x.k} ${Math.round(100*x.c/t.total)}%`).join(", ");
    det=`Tutupan sekitar titik (± 130 m): ${bag}. `+(t.pohon>=0.5?"Didominasi pohon, jadi dianggap hutan. Tutupan pohon juga mencakup kebun pohon seperti kopi bernaungan, karet atau sawit, jadi pilih yang sesuai.":t.bangunan>=0.5?"Didominasi bangunan; pastikan titiknya tepat di lahan.":"Bukan didominasi pohon, jadi dianggap kebun atau lahan budidaya. Pilih yang sesuai bila berbeda.");
  }else det="Tutupan lahan tidak terbaca otomatis. Pilih jenis lahannya.";
  $("det").textContent=det;
  seg($("arah"),Object.entries(ARAH),st.arah,k=>{st.arahUser=true;st.adaUser=false;st.arah=k;st.ada=adaAwal(k);st.semua=false;render();});
  $("chips").innerHTML=adaList().map(p=>`<button type="button" data-id="${esc(p.id)}" aria-label="Hapus ${esc(p.nm)}">${esc(p.nm)}<span aria-hidden="true">×</span></button>`).join("")||`<span class="mannote">Belum ada yang dipilih.</span>`;
  $("chips").onclick=e=>{const b=e.target.closest("button");if(!b)return;st.ada=st.ada.filter(x=>x!==b.dataset.id);st.adaUser=true;render();};
  const pil=new Set(st.ada),grp=(j,lbl)=>`<optgroup label="${esc(lbl)}">${PL.filter(p=>p.jenis===j&&!pil.has(p.id)).sort((a,b)=>a.nm.localeCompare(b.nm,"id")).map(p=>`<option value="${esc(p.id)}">${esc(p.nm)}</option>`).join("")}</optgroup>`;
  const um=Object.values(UMUM).filter(u=>!pil.has(u.id)).map(u=>`<option value="${u.id}">${esc(u.nm)}</option>`).join("");
  $("adasel").innerHTML=`<option value="">Tambah tanaman yang sudah ada…</option>`+(um?`<optgroup label="Belum tahu jenisnya">${um}</optgroup>`:"")+grp("kebun","Tanaman perkebunan")+grp("hutan","Pohon hutan")+grp("penaung","Penaung");
}
/* jenis yang diketahui menggantikan isian umum yang sama golongannya */
$("adasel").addEventListener("change",e=>{
  const v=e.target.value;if(!v)return;const p=tanaman(v);
  if(!st.ada.includes(v)){
    if(!UMUM[v]&&p.jenis!=="penaung"){const g=p.jenis==="kebun"?"_kebun":"_hutan";st.ada=st.ada.filter(x=>x!==g);}
    st.ada.push(v);
  }
  st.adaUser=true;render();
});

const LBL={ok:["ok","langsung"],no:["no","tidak tersedia"],wait:["wait","memuat"],none:["no","belum"]};
function status(){
  if(!st.lok){$("status").innerHTML="";return;}
  const n={dem:"Ketinggian dan lereng",iklim:"Iklim",tanah:"Tanah",tutupan:"Tutupan lahan",kawasan:"Kawasan lindung",gbif:"Serangga"};
  $("status").innerHTML=Object.entries(n).map(([k,t])=>{const[c,w]=LBL[st.src[k]||"none"];return`<span class="${c}">${t}: ${w}</span>`;}).join("");
}
const tagLive=k=>st.src[k]==="ok"?`<span class="tag t-live">data langsung</span>`:"";
const tagMan=`<span class="tag t-est">isian manual</span>`;
function facts(){
  const L=st.lok,e=st.env,h=E(),T=suhu(h),R=hujanTahunan(),bk=bulanKering(),s=S();
  $("kondt").textContent="Kondisi "+L.lengkap;
  const F=[];
  F.push(["Koordinat",`${dec(L.lat,5)}, ${dec(L.lon,5)}`,L.lengkap,L.manual?tagMan:""]);
  if(st.man.elev!=null)F.push(["Ketinggian titik",`${fmt(h)} mdpl`,e.elev!=null?`Angka otomatis ${fmt(e.elev)} mdpl`:"Diisi sendiri",tagMan]);
  else if(e.elev!=null)F.push(["Ketinggian titik",`${fmt(e.elev)} mdpl`,`Sekitar titik: ${fmt(e.gridMin)} – ${fmt(e.gridMax)} mdpl`+(e.cadangan?". Open-Meteo tidak menjawab, jadi dibaca dari AWS Terrain Tiles":""),tagLive("dem")]);
  else F.push(["Ketinggian titik",st.src.dem==="wait"?"Memuat…":"Belum ada",st.src.dem==="wait"?"Menghubungi Open-Meteo":"Isi lewat bagian Isi angka sendiri",""]);
  if(st.man.lereng!=null)F.push(["Kemiringan lereng",`± ${fmt(s)}%`,SLOPE[kelasLereng(s)].nm+(e.lereng!=null?`; angka otomatis ${fmt(e.lereng)}%`:""),tagMan]);
  else if(e.lereng!=null)F.push(["Kemiringan lereng",`± ${fmt(e.lereng)}%`,SLOPE[kelasLereng(e.lereng)].nm+(e.cadangan?"; diukur dari ubin ketinggian ± 38 m":"; diukur dari DEM 90 m"),tagLive("dem")]);
  if(T!=null)F.push(["Suhu rata-rata",`${dec(T)} °C`,`Pada ${fmt(h)} mdpl, dikoreksi dari grid NASA POWER`,tagLive("iklim")]);
  else F.push(["Suhu dan hujan",st.src.iklim==="wait"?"Memuat…":st.src.iklim==="no"?"Tidak tersedia":"Menunggu ketinggian",st.src.iklim==="no"?"NASA POWER tidak dapat dihubungi; muat ulang halaman nanti":st.src.iklim==="wait"?"Menghubungi NASA POWER":"Suhu dihitung dari ketinggian titik",""]);
  if(R!=null)F.push(["Curah hujan",`± ${fmt(R)} mm/thn`,`${bk} bulan kering (di bawah 60 mm), rata-rata 2001 – 2025`,tagLive("iklim")]);
  const t=e.tanah;
  if(t)F.push(["Tanah",t.wrb||"pH "+dec(t.phh2o),`pH ${dec(t.phh2o)}${t.clay!=null?", liat "+fmt(t.clay)+"%":""}${t.soc!=null?", C-organik "+fmt(t.soc)+" g/kg":""}; hasil model 250 m`,tagLive("tanah")]);
  else F.push(["Tanah",st.src.tanah==="wait"?"Memuat…":"Tidak tersedia",st.src.tanah==="wait"?"Menghubungi SoilGrids":"Layanan SoilGrids sedang dijeda. Lihat petanya di soilgrids.org",""]);
  const tc=e.tutupan;
  if(tc){const u=tc.urut[0];F.push(["Tutupan lahan",kapital(WC[u.k]||"kelas "+u.k)+` ${Math.round(100*u.c/tc.total)}%`,`ESA WorldCover 2021, ${tc.total} titik contoh dalam ± 130 m`,tagLive("tutupan")]);}
  else F.push(["Tutupan lahan",st.src.tutupan==="wait"?"Memuat…":"Tidak tersedia",st.src.tutupan==="wait"?"Menghubungi Planetary Computer":"Pilih jenis lahan secara manual",""]);
  const kw=e.kawasan,iucn=x=>x.iucn_cat&&!/not/i.test(x.iucn_cat)?"IUCN "+x.iucn_cat:"";
  if(kw){
    if(kw.di.length)F.push(["Kawasan lindung",kw.di[0].name,[kw.di[0].desig,iucn(kw.di[0])].filter(Boolean).join(", ")+"; menurut WDPA",tagLive("kawasan")]);
    else F.push(["Kawasan lindung","Tidak tercatat",(kw.dekat.length?`Dalam 3 km ada ${kw.dekat.map(x=>x.name).slice(0,2).join(" dan ")}. `:"")+"WDPA belum memuat banyak hutan lindung dan hutan produksi di Indonesia; cek peta kawasan hutan KLHK.",tagLive("kawasan")]);
  }else F.push(["Kawasan lindung",st.src.kawasan==="wait"?"Memuat…":"Tidak tersedia",st.src.kawasan==="wait"?"Menghubungi WDPA":"WDPA tidak dapat dihubungi; cek peta kawasan hutan KLHK",""]);
  if(e.gbifTotal!=null)F.push(["Catatan serangga GBIF",fmt(e.gbifTotal),"Dalam radius 25 km",tagLive("gbif")]);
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
function proyLi(x){
  if(!st.proyeksi||x.sc==null||x.c==="x")return"";
  const y=nilaiProyeksi(x.p);if(!y||y.sc==null)return"";
  const d=y.sc-x.sc,cls=y.sc<40?"v-d":d<=-10?"v-c":"v-b";
  return ` <span class="proy ${cls}">${st.proyeksi.label}: ${y.sc} (${d>0?"+":""}${d}), ${esc(y.v.toLowerCase())}</span>`;
}
function list(Lr){
  const A=adaList(),h=E();
  $("rect").textContent=st.arah==="hutan"?"Tanaman perkebunan yang cocok di hutan ini":"Tanaman untuk menjadikan kebun ini agroforestri";
  $("recl").textContent=(h==null?"Penilaian menunggu ketinggian titik. ":`Dinilai untuk titik ${fmt(h)} mdpl. `)
    +(A.length?`Tanaman yang sudah ada: ${sebut(A)}. `:"Belum ada tanaman yang dipilih sebagai tanaman yang sudah ada, jadi cahaya tidak ikut dinilai. ")
    +(st.arah==="hutan"?"Tegakan menjadi atap; daftar ini mengisi lapisan di bawah dan di celahnya.":"Daftar ini mengisi lapisan tajuk yang masih kosong, di atas maupun di bawah tanaman yang ada.")
    +(diKawasan()?" Titik ini berada di kawasan lindung, lihat catatan di bawah.":"");
  const col={a:"var(--ok)",b:"var(--leaf)",c:"var(--ochre)",d:"var(--no)",x:"var(--no)",w:"var(--mut)"};
  const tampil=st.semua?Lr:Lr.filter(x=>"abcw".includes(x.c));
  const sisa=Lr.length-tampil.length;
  $("list").innerHTML=tampil.map(x=>`<div class="row ${x.c==="x"?"x":""}">
<div class="nm"><b>${esc(x.p.nm)}</b><i>${esc(x.p.lt)} · ${esc(JENIS[x.p.jenis].toLowerCase())} · ${esc(STR[x.p.st].nm.toLowerCase())}</i>${x.est||(x.p.ec&&x.p.ec.kerabat)?` <span class="tag t-est">${x.est?"perkiraan":"data kerabat"}</span>`:""}</div>
<div class="why">${esc(x.p.fn)}${proyLi(x)}<div class="bar"><i style="width:${x.sc==null||x.c==="x"?0:x.sc}%;background:${col[x.c]}"></i></div><ul>${x.why.map(w=>`<li>${esc(w)}</li>`).join("")}</ul></div>
<div class="vd v-${x.c}">${x.sc==null||x.c==="x"?"":x.sc+"<br>"}${esc(x.v)}</div></div>`).join("")||`<p>Semua tanaman di daftar dinilai tidak cocok di titik ini.</p>`;
  const b=$("more");
  b.classList.toggle("hidden",!st.semua&&sisa===0);
  b.textContent=st.semua?"Sembunyikan yang tidak cocok":`Tampilkan ${sisa} tanaman lain yang tidak cocok`;
}
$("more").addEventListener("click",()=>{st.semua=!st.semua;list(kandidat());});
function plan(Lr){
  const P=pilih(Lr),A=adaList();
  const by=[1,2,3,4,5].map(i=>A.filter(a=>a.st===i).map(a=>({nm:a.nm,jr:"sudah ada, dipertahankan"})).concat(P.filter(x=>x.p.st===i).slice(0,4).map(x=>x.p)));
  const silau=A.filter(a=>a.teduh!=null&&a.teduh<=1);
  $("polal").textContent=(st.arah==="hutan"
    ?"Tegakan hutan tetap menjadi atap. Tanaman perkebunan yang tahan naungan ditanam di bawahnya, dan yang butuh lebih banyak cahaya di celah atau bukaan tajuk, tanpa menebang tegakan."
    :"Kebun diubah bertahap: penaung sementara atau penambat nitrogen lebih dulu, lalu pohon serbaguna dan pohon kayu di batas kebun dan lereng curam, sehingga lapisan tajuk yang kosong terisi.")
    +(silau.length?` ${kapital(sebut(silau))} butuh cahaya penuh menurut EcoCrop, jadi pohon tinggi ditempatkan di batas atau dengan jarak lebar.`:"")
    +" Tiap lapisan menampilkan paling banyak empat tanaman baru dengan nilai tertinggi.";
  $("plan").innerHTML=[1,2,3,4,5].map(i=>`<div><b>${STR[i].nm} · ${STR[i].r}</b>${by[i-1].length?by[i-1].map(p=>`${esc(p.nm)}: ${esc(p.jr)}`).join("<br>"):`<span style="color:var(--mut)">Belum ada yang cocok</span>`}</div>`).join("");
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
<div class="ben"><div class="h">Serangga yang ikut terbantu</div><ul>${x.p.be.map(serLi).join("")}</ul></div></div>`).join(""):`<p>Belum ada tanaman yang direkomendasikan.</p>`;
  const t=st.env.gbifTop;
  $("topbugs").innerHTML=t&&t.length?`<ol class="top">${t.map(x=>`<li><a href="https://www.gbif.org/species/${encodeURIComponent(x.key)}" target="_blank" rel="noopener"><i>${esc(x.sci)}</i></a>${x.nama?" · "+esc(x.nama):""} <span class="cnt">${esc([x.ordo,x.fam].filter(Boolean).join(", "))} · ${fmt(x.n)} catatan</span></li>`).join("")}</ol>`
    :`<p class="lead2">${st.src.gbif==="wait"?"Memuat dari GBIF…":"GBIF tidak dapat dihubungi saat ini."}</p>`;
}
function rules(){
  const on=diKawasan();$("aturan").classList.toggle("hidden",!on);if(!on)return;
  const k=st.env.kawasan.di,ket=x=>[x.desig,x.iucn_cat&&!/not/i.test(x.iucn_cat)?"kategori IUCN "+x.iucn_cat:""].filter(Boolean).join(", ");
  $("rulesbox").innerHTML=`<p class="lead2" style="margin-top:6px">Menurut WDPA, titik ini berada di dalam ${k.map(x=>`<b>${esc(x.name)}</b>${ket(x)?` (${esc(ket(x))})`:""}`).join(" dan ")}${k[0].mang_auth&&!/not/i.test(k[0].mang_auth)?`, dikelola ${esc(k[0].mang_auth)}`:""}.</p>
<ul class="lead2">
<li>Di kawasan konservasi dan hutan lindung, kecocokan iklim saja belum cukup: penanaman mengikuti zonasi atau blok pengelolaan dan izin pengelola kawasan.</li>
<li>Jenis asing yang dapat menyebar, seperti kaliandra dan lamtoro, tidak dianjurkan. Jenis asing lain diberi catatan perlu persetujuan pengelola, dan jenis asli diutamakan.</li>
<li>Untuk taman hutan raya, kemitraan kehutanan di blok pemanfaatan disebut dalam Permen LHK P.83/2016 Pasal 43, yang telah diganti Permen LHK No. 9 Tahun 2021.</li>
<li>Batas zonasi atau blok tiap kawasan belum tersedia sebagai data terbuka, jadi halaman ini tidak menentukan blok titik ini. Cocokkan dengan pengelola kawasan sebelum menanam.</li>
</ul>`;
}
function sumber(){
  $("dstab").innerHTML=`<tr><th>Layanan</th><th>Dipakai untuk</th><th>Lisensi</th><th>Batas</th></tr>`+SUM.layanan.map(s=>`<tr><td><a href="${esc(s.u)}" target="_blank" rel="noopener">${esc(s.nama)}</a><br><span class="cnt">${esc(s.data)}</span></td><td>${esc(s.isi)}</td><td>${esc(s.lisensi)}</td><td>${esc(s.batas)}</td></tr>`).join("");
  $("noapi").innerHTML=SUM.tanpaAPI.map(s=>`<li><b>${esc(s.nama)}.</b> ${esc(s.ket)}</li>`).join("");
  $("srcs").innerHTML=Object.values(SUM.pustaka).map(s=>`<li>${esc(s.t)}${s.u?` <a href="${esc(s.u)}" target="_blank" rel="noopener">Buka sumber</a>`:""}</li>`).join("");
}

/* ---------- penampang lanskap ---------- */
const svg=$("scape");
/* Ilustrasi tanaman (dibuat dengan Gemini). Ukuran asli dipakai untuk menjaga perbandingan lebar-tinggi. */
const SPRW={bulat:[232,229],lada:[97,280],cemara:[155,300],kakao:[231,241],kopi:[210,223],legum:[224,257],palem:[216,300],pinus:[186,300],pisang:[236,290],rumpun:[217,216],teh:[226,134],tinggi:[201,300]};
const SPR_ID={arabika:"kopi",robusta:"kopi",kakao:"kakao",teh:"teh",nilam:"teh",lada:"lada",vanili:"lada",_kebun:"teh",pisang:"pisang",pinus:"pinus",cemara:"cemara",_hutan:"tinggi",lamtoro:"legum",dadap:"legum",gamal:"legum",kaliandra:"legum",tephrosia:"legum",sengon:"legum",petai:"legum",jengkol:"legum"};
const SPR_F={kopi:"kopi",perdu:"teh",palem:"palem",rumpun:"rumpun",pinus:"pinus",tinggi:"tinggi",bulat:"bulat"};
const sprKey=it=>SPR_ID[it.id]||SPR_F[it.f]||"bulat";
let sprOK=false;
(function muatGambar(){
  if(typeof Image==="undefined")return;
  const urls=["img/latar.webp",...Object.keys(SPRW).map(k=>`img/tanaman/${k}.webp`)];
  Promise.all(urls.map(u=>new Promise((ok,no)=>{const i=new Image();i.onload=ok;i.onerror=no;i.src=u;}))).then(()=>{sprOK=true;draw();}).catch(()=>{});
})();
function sprite(k,x,y,h,old,flip){
  const [sw,sh]=SPRW[k]||SPRW.bulat,w=Math.max(h*sw/sh,14);
  return `<g opacity="${old?0.55:1}"><ellipse cx="${x}" cy="${y+3}" rx="${Math.max(10,w*0.38)}" ry="4" fill="#1a1208" opacity=".35"/><image href="img/tanaman/${k}.webp"${flip?` transform="translate(${(2*x).toFixed(1)} 0) scale(-1 1)"`:""} x="${(x-w/2).toFixed(1)}" y="${(y-h+2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" preserveAspectRatio="none"/></g>`;
}
function latar(W,H){
  return `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bcd6d4"/><stop offset="1" stop-color="#f3e6c8"/></linearGradient><linearGradient id="soil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5e3f20"/><stop offset=".18" stop-color="#6f4b27"/><stop offset="1" stop-color="#2f1f0e"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#sky)"/><image href="img/latar.webp" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"/>`;
}
function tanah(W,H,ground){
  let gp=`M0 ${H} L0 ${ground(0)}`,gl=`M0 ${ground(0)}`;for(let x=0;x<=W;x+=10){gp+=` L${x} ${ground(x).toFixed(1)}`;gl+=` L${x} ${ground(x).toFixed(1)}`;}
  return `<path d="${gp} L${W} ${H} Z" fill="url(#soil)"/><path d="${gl}" fill="none" stroke="#3b2814" stroke-width="10" stroke-opacity=".45" transform="translate(0 7)"/><path d="${gl}" fill="none" stroke="#6f9a4f" stroke-width="5"/>`;
}
function contoh(W,H){
  const gy=H-58,top=gy-110,ground=x=>gy-30+20*(x/W-0.5)-6*Math.sin(x/90);
  /* Contoh konsep, bukan skala meter: tinggi relatif tiap strata. */
  const C=[["bulat",.52],["kopi",.2],["rumpun",.12],["tinggi",.9],["kopi",.2],["legum",.5],["pisang",.3],["kopi",.2],["palem",.72],["rumpun",.12],["legum",.46],["kopi",.2]];
  const n=W<560?8:C.length,L=C.slice(0,n),step=(W-60)/n,pos=L.map(([k,f],i)=>({k,f,x:30+step*(i+0.5)}));
  let s=latar(W,H);
  [...pos].sort((a,b)=>b.f-a.f).forEach(p=>{s+=sprite(p.k,p.x,ground(p.x),Math.max(p.f*top,24),false);});
  s+=tanah(W,H,ground);
  const bw=Math.min(W-24,420),sm=W<480,f1=sm?15:18,f2=sm?13:15;
  s+=`<rect x="${(W-bw)/2}" y="18" width="${bw}" height="62" rx="12" fill="#0d2c1f" fill-opacity=".82"/><text x="${W/2}" y="44" text-anchor="middle" fill="#fff" font-size="${f1}" font-weight="700" font-family="Source Sans 3,sans-serif">Ketik nama kecamatan atau klik peta</text><text x="${W/2}" y="67" text-anchor="middle" fill="#cfe3d6" font-size="${f2}" font-family="Source Sans 3,sans-serif">${sm?"Penampang muncul setelah lokasi dipilih":"Penampang untuk lokasi Anda muncul setelah lokasi dipilih"}</text>`;
  return s;
}
function draw(){
  const W=svg.clientWidth||700,H=svg.clientHeight||440;
  svg.setAttribute("viewBox",`0 0 ${W} ${H}`);
  if(!st.lok){
    if(sprOK){svg.innerHTML=contoh(W,H);$("scapecap").textContent="Contoh agroforestri bertingkat: pohon tinggi dan penaung di atas, kopi dan pisang di tengah, tanaman rimpang di lantai. Ilustrasi tanaman dibuat dengan bantuan AI.";return;}
    svg.innerHTML=`<rect width="${W}" height="${H}" fill="#0d2c1f"/><text x="${W/2}" y="${H/2-10}" text-anchor="middle" fill="#cfe3d6" font-size="18" font-family="Source Sans 3,sans-serif">Ketik nama kecamatan atau klik peta</text><text x="${W/2}" y="${H/2+18}" text-anchor="middle" fill="#cfe3d6" fill-opacity=".75" font-size="15" font-family="Source Sans 3,sans-serif">Penampang lanskap muncul setelah lokasi dipilih</text>`;
    $("scapecap").textContent="";return;
  }
  const P=pilih(kandidat()),ks=kelasS()||"sedang",h=E(),A=adaList();
  const gy=H-58,mpx=(gy-120)/42,drop={sangat:120,curam:90,sedang:50,landai:12}[ks];
  const ground=x=>gy-30+drop*(x/W-0.5)-6*Math.sin(x/90);
  const items=[];
  A.forEach(a=>{const n=a.st>=4||a.id==="_hutan"?2:1;for(let k=0;k<n;k++)items.push({id:a.id,nm:a.pendek||a.nm,st:a.st,h:a.h,f:a.f,old:true,nolab:k>0});});
  const room=W<560?6:9,baru=[...P].sort((a,b)=>b.sc-a.sc).slice(0,Math.max(0,room-items.length));
  baru.forEach(x=>items.push({id:x.p.id,nm:x.p.nm,st:x.p.st,h:x.p.h,f:x.p.f}));
  const tall=items.filter(i=>i.st<=2),low=items.filter(i=>i.st>2),seq=[];
  while(tall.length||low.length){if(tall.length)seq.push(tall.shift());if(low.length)seq.push(low.shift());if(low.length&&!tall.length)seq.push(low.shift());}
  const step=(W-70)/Math.max(seq.length,1);
  let s;
  if(sprOK)s=latar(W,H);
  else{s=`<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f6a47"/><stop offset="1" stop-color="#0d2c1f"/></linearGradient><linearGradient id="soil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a5326"/><stop offset="1" stop-color="#3e2a14"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#sky)"/>`;
    s+=`<path d="M0 ${gy-120} Q ${W*0.25} ${gy-200} ${W*0.5} ${gy-140} T ${W} ${gy-170} V ${H} H 0 Z" fill="#2c7a52" opacity=".35"/><path d="M0 ${gy-60} Q ${W*0.3} ${gy-120} ${W*0.6} ${gy-70} T ${W} ${gy-90} V ${H} H 0 Z" fill="#23704a" opacity=".45"/>`;}
  const lc=sprOK?"#17392a":"#cfe3d6",ls=sprOK?`paint-order="stroke" stroke="#eef3e6" stroke-width="3" stroke-opacity=".7"`:"";
  let strata="";
  [[30,"Pohon tinggi"],[15,"Kanopi"],[5,"Tajuk tengah"]].forEach(([m,t])=>{const y=gy-30-m*mpx;strata+=`<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="${lc}" stroke-opacity="${sprOK?.3:.18}" stroke-dasharray="4 6"/><text x="8" y="${y-6}" fill="${lc}" fill-opacity="${sprOK?.85:.7}" font-size="13" font-family="Source Sans 3,sans-serif" ${ls}>${t} ${m} m</text>`;});
  if(!sprOK)s+=strata;
  if(!sprOK){let gp=`M0 ${H} L0 ${ground(0)}`,gl=`M0 ${ground(0)}`;for(let x=0;x<=W;x+=10){gp+=` L${x} ${ground(x).toFixed(1)}`;gl+=` L${x} ${ground(x).toFixed(1)}`;}
    s+=`<path d="${gp} L${W} ${H} Z" fill="url(#soil)"/><path d="${gl}" fill="none" stroke="#5aa86e" stroke-width="5"/>`;}
  const labs=[],pos=seq.map((it,i)=>{const x=45+step*(i+0.5),y=ground(x),hp=Math.max(it.h*mpx,sprOK?30:14);return {it,i,x,y,hp};});
  if(sprOK){const nk={};pos.forEach(p=>{const k=sprKey(p.it);nk[k]=(nk[k]||0)+1;p.k=k;p.flip=nk[k]%2===0;});
    [...pos].sort((a,b)=>a.it.st-b.it.st||b.hp-a.hp).forEach(p=>{s+=sprite(p.k,p.x,p.y,p.hp,p.it.old,p.flip);});s+=tanah(W,H,ground)+strata;}
  else pos.forEach(p=>{s+=glyph(p.it.f,p.x,p.y,p.hp,p.it.old);});
  pos.forEach(({it,i,x,y,hp})=>{if(!it.nolab)labs.push({x,y:it.st<=2?y-hp-8:y-hp-10-(i%4===1?20:0),t:it.nm,old:it.old});});
  labs.forEach(l=>{s+=`<text x="${l.x}" y="${Math.max(16,l.y)}" text-anchor="middle" fill="${l.old?"#cfe3d6":"#fff"}" font-size="14" font-weight="700" font-family="Source Sans 3,sans-serif" paint-order="stroke" stroke="#0d2c1f" stroke-width="4">${esc(l.t)}${l.old?" (ada)":""}</text>`;});
  const nm=st.lok.lengkap.split(",")[0];
  s+=`<text x="${W-10}" y="${H-14}" text-anchor="end" fill="#f2e3c6" font-size="14" font-family="Source Sans 3,sans-serif" paint-order="stroke" stroke="#2f1f0e" stroke-width="3">${esc(nm)}${h!=null?" · "+fmt(h)+" mdpl":""}${kelasS()?" · "+esc(SLOPE[ks].nm.toLowerCase()):""}</text>`;
  svg.innerHTML=s;
  $("scapecap").textContent=(P.length?`Penampang skematis: tanaman yang sudah ada (pudar) dan ${baru.length} dari ${P.length} tanaman yang cocok, disusun menurut strata tajuk. Tinggi tanaman mengikuti skala meter di sisi kiri${sprOK?"; tanaman di bawah 5 m digambar sedikit lebih besar agar terlihat":""}.`:h==null||st.src.iklim==="wait"?"Menunggu data ketinggian dan iklim.":"Belum ada tanaman yang lolos penilaian di titik ini.")+(sprOK?" Ilustrasi tanaman dibuat dengan bantuan AI.":"");
}
function glyph(f,x,y,h,old){
  let g=`<g opacity="${old?0.55:1}"><ellipse cx="${x+h*0.12}" cy="${y+4}" rx="${Math.max(10,h*0.22)}" ry="4" fill="#000" opacity=".25"/>`;
  if(f==="pinus"){g+=`<rect x="${x-3}" y="${y-h}" width="6" height="${h}" fill="#5b3b1d"/>`;for(let k=0;k<4;k++){const yy=y-h+k*h*0.17,w=h*(0.1+k*0.05);g+=`<path d="M${x} ${yy} L${x-w} ${yy+h*0.22} L${x+w} ${yy+h*0.22} Z" fill="${k%2?"#2b6a3f":"#235a35"}"/>`;}}
  else if(f==="tinggi"||f==="bulat"){const rx=f==="tinggi"?h*0.2:h*0.32,ry=h*0.3,cy=y-h+ry;
    g+=`<rect x="${x-Math.max(2,h*0.025)}" y="${cy}" width="${Math.max(4,h*0.05)}" height="${y-cy}" fill="#5b3b1d"/><ellipse cx="${x}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#3f8a55"/><path d="M${x+rx} ${cy} A ${rx} ${ry} 0 0 1 ${x-rx*0.3} ${cy+ry*0.95} Q ${x+rx*0.3} ${cy+ry*0.2} ${x+rx} ${cy} Z" fill="#2b6a3f"/><ellipse cx="${x-rx*0.35}" cy="${cy-ry*0.4}" rx="${rx*0.3}" ry="${ry*0.22}" fill="#7fc28a" opacity=".7"/>`;}
  else if(f==="palem"){g+=`<path d="M${x-3} ${y} Q ${x+4} ${y-h*0.5} ${x} ${y-h*0.82} L${x+4} ${y-h*0.82} Q ${x+8} ${y-h*0.5} ${x+3} ${y} Z" fill="#4a3220"/>`;const cx=x+2,cy=y-h*0.82;
    [-150,-120,-90,-60,-30,-170,-10].forEach((a,i)=>{const r=h*0.3,ex=cx+r*Math.cos(a*Math.PI/180),ey=cy+r*Math.sin(a*Math.PI/180)+r*0.35;g+=`<path d="M${cx} ${cy} Q ${(cx+ex)/2} ${Math.min(cy,ey)-r*0.25} ${ex} ${ey}" stroke="${i%2?"#3f8a55":"#5aa86e"}" stroke-width="5" fill="none" stroke-linecap="round"/>`;});}
  else if(f==="kopi"||f==="perdu"){const r=Math.max(9,h*0.42);for(let k=-1;k<=1;k++){const bx=x+k*r*1.6;g+=`<rect x="${bx-1.5}" y="${y-r}" width="3" height="${r}" fill="#5b3b1d"/><ellipse cx="${bx}" cy="${y-r*1.2}" rx="${r}" ry="${r*0.9}" fill="#2f7a46"/><ellipse cx="${bx+r*0.3}" cy="${y-r*0.9}" rx="${r*0.6}" ry="${r*0.5}" fill="#245f37"/>`;if(f==="kopi")for(let c=0;c<3;c++)g+=`<circle cx="${bx-r*0.4+c*r*0.4}" cy="${y-r*(0.8+0.25*(c%2))}" r="2.6" fill="#d9473b"/>`;}}
  else if(f==="rumpun"){for(let k=-4;k<=4;k++){const ex=x+k*h*0.12,ey=y-h*(0.7+0.3*Math.cos(k/2));g+=`<path d="M${x+k*2} ${y} Q ${x+k*h*0.05} ${(y+ey)/2} ${ex} ${ey}" stroke="${k%2?"#5aa86e":"#3f8a55"}" stroke-width="5" fill="none" stroke-linecap="round"/>`;}}
  return g+"</g>";
}

/* ---------- peta ---------- */
let map=null,mark=null;
function siapkanPeta(){
  if(typeof window.L==="undefined"||!window.L.map){$("map").classList.add("hidden");$("mapnote").textContent="Peta tidak dapat dimuat di sini. Cari nama tempat atau isi koordinat lewat Isi angka sendiri.";return;}
  map=window.L.map("map",{scrollWheelZoom:false}).setView([-6.95,107.6],8);
  window.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:18,attribution:'© <a href="https://www.openstreetmap.org/copyright">kontributor OpenStreetMap</a>'}).addTo(map);
  map.on("click",e=>titikBaru(e.latlng.lat,e.latlng.lng));
}
function petaKe(L){if(!map)return;const ll=[L.lat,L.lon];if(mark)mark.setLatLng(ll);else mark=window.L.marker(ll).addTo(map);map.setView(ll,Math.max(map.getZoom(),13));}

/* ---------- isian ---------- */
$("findf").addEventListener("submit",async e=>{
  e.preventDefault();const q=$("q").value.trim();if(!q)return;
  if(Date.now()-lastQ<1100)return;lastQ=Date.now();
  $("hits").innerHTML=`<li style="color:#cfe3d6;font-size:15px">Mencari…</li>`;
  const pakai=h=>{$("hits").innerHTML="";titikBaru(+h.lat,+h.lon,h.display_name.split(",").slice(0,3).join(","));};
  try{
    let r=await getJSON(`https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=id&limit=5&accept-language=id&q=${encodeURIComponent(q)}`,10000);
    /* buang hasil yang labelnya sama persis; bila tinggal satu, langsung pakai */
    const jenis={village:"desa",hamlet:"dusun",suburb:"kelurahan",neighbourhood:"lingkungan",town:"kota kecil",city:"kota",county:"kabupaten",municipality:"kecamatan",subdistrict:"kecamatan",city_district:"kecamatan",district:"kecamatan",state:"provinsi"};
    const seen=new Set();r=r.filter(h=>{const k=h.display_name+"|"+(h.addresstype||"");if(seen.has(k))return false;seen.add(k);return true;});
    const lbl=h=>{const dup=r.filter(x=>x.display_name===h.display_name).length>1,t=jenis[h.addresstype]||h.addresstype;return h.display_name+(dup&&t?` (${t})`:"");};
    if(r.length===1){pakai(r[0]);return;}
    $("hits").innerHTML=r.length?r.map((h,i)=>`<li><button type="button" data-i="${i}">${esc(lbl(h))}</button></li>`).join(""):`<li style="color:#cfe3d6;font-size:15px">Tidak ditemukan. Coba nama kecamatan dengan kabupatennya, mis. Cikajang Garut.</li>`;
    $("hits").onclick=ev=>{const b=ev.target.closest("button");if(b)pakai(r[+b.dataset.i]);};
  }catch(err){$("hits").innerHTML=`<li style="color:#cfe3d6;font-size:15px">Pencarian tidak dapat dihubungi. Klik peta atau isi koordinat lewat Isi angka sendiri.</li>`;$("manual").open=true;}
});
$("coordf").addEventListener("submit",e=>{
  e.preventDefault();const a=num($("lat").value),b=num($("lon").value);
  if(a!=null&&b!=null&&Math.abs(a)<=90&&Math.abs(b)<=180){$("lat").value="";$("lon").value="";titikBaru(a,b,null,{manual:true});}
});
$("manf").addEventListener("submit",e=>{
  e.preventDefault();if(!st.lok)return;
  const h=num($("melev").value),s=num($("mslope").value);
  st.man.elev=h!=null&&h>-100&&h<6000?Math.round(h):null;
  st.man.lereng=s!=null&&s>=0&&s<400?s:null;
  render();
});
$("mauto").addEventListener("click",()=>{st.man={elev:null,lereng:null};$("melev").value="";$("mslope").value="";render();});

/* alamat halaman menyimpan titik, tanaman yang ada, dan isian rancangan, sehingga bisa dibagikan */
function hashTitik(){return st.lok?`titik=${st.lok.lat.toFixed(5)},${st.lok.lon.toFixed(5)}`:"";}
function tulisHash(){
  if(!st.lok)return;
  const bag=[hashTitik()];
  if(st.adaUser)bag.push("ada="+st.ada.map(encodeURIComponent).join(","));
  if(st.arahUser)bag.push("lahan="+st.arah);
  AF.hooks.forEach(h=>{if(h.hash){const x=h.hash();if(x)bag.push(x);}});
  const h="#"+bag.join("&");if(location.hash!==h)history.replaceState(null,"",h);
}
function render(){controls();status();draw();if(!st.lok)return;facts();const Lr=kandidat();list(Lr);plan(Lr);bugs(Lr);rules();AF.hooks.forEach(h=>{try{h.render&&h.render(Lr);}catch(e){console.error(e);}});tulisHash();}

function dariHash(){
  const h=location.hash.slice(1),m=h.match(/^titik=(-?[\d.]+),(-?[\d.]+)(?:&(.*))?$/);
  if(!m){render();return;}
  const ex={};(m[3]||"").split("&").forEach(p=>{const i=p.indexOf("=");if(i>0)ex[p.slice(0,i)]=decodeURIComponent(p.slice(i+1));});
  st.hashEx=ex;
  if(ex.ada){const v=ex.ada.split(",").filter(x=>tanaman(x));if(v.length){st.ada=v;st.adaUser=true;}}
  titikBaru(+m[1],+m[2],null,{dariHash:true});
  if(ex.lahan&&ARAH[ex.lahan]){st.arah=ex.lahan;st.arahUser=true;render();}
}
window.addEventListener("hashchange",()=>{const t=location.hash.slice(1).split("&")[0];if(!st.lok||t!==hashTitik())dariHash();});

/* antarmuka untuk modul rancangan (rancang.js) */
function nilaiProyeksi(p){
  const P=st.proyeksi;if(!P||st.env.tGrid==null||!st.env.hujanBulanan)return null;
  const t0=st.env.tGrid,h0=st.env.hujanBulanan;
  st.env.tGrid=t0+P.dT;st.env.hujanBulanan=h0.map((v,i)=>v*P.rasio[i]);
  try{return nilai(p);}finally{st.env.tGrid=t0;st.env.hujanBulanan=h0;}
}
const AF=window.AF={st,hooks:[],PL:()=>PL,SUM:()=>SUM,kandidat,pilih,nilai,nilaiProyeksi,tanaman,adaList,E,S,suhu,hujanTahunan,bulanKering,diKawasan,render,esc,fmt,dec,num,sebut,kapital,STR,JENIS,HARI};
async function mulai(){
  try{
    const [a,c]=await Promise.all(["data/tanaman.json?v=8","data/sumber.json?v=8"].map(u=>getJSON(u,10000)));
    PL=a.tanaman;SUM=c;
  }catch(e){document.querySelector("header").insertAdjacentHTML("afterend",`<p class="band warn">Berkas data tidak dapat dibaca (${esc(e.message)}). Buka halaman lewat server web, bukan langsung dari berkas.</p>`);return;}
  sumber();siapkanPeta();
  AF.hooks.forEach(h=>{try{h.mulai&&h.mulai();}catch(e){console.error(e);}});
  dariHash();
  if(typeof ResizeObserver!=="undefined")new ResizeObserver(()=>draw()).observe(svg);
}
mulai();
})();
