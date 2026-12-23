// Uji halaman agroforestri dengan jsdom dan data layanan tiruan untuk kasus Jawa Barat.
const fs=require("fs"),path=require("path");
const {JSDOM}=require("jsdom");
const ROOT=process.argv[2]||"/home/claude/agroforestri";
const html=fs.readFileSync(path.join(ROOT,"index.html"),"utf8").replace(/<script[^>]*src=[^>]*><\/script>/g,"").replace(/<link[^>]*>/g,"");

function mm(arr){return arr;}
const KASUS={
  cimenyan:{lat:-6.8650,lon:107.6800,elev:1200,lereng:20,tGrid:22.0,elevGrid:900,hujan:[10.5,10,10.5,9,6,3.2,2.2,1.6,3,6.5,10,11],pohon:0.3,wdpa:[],ph:5.6},
  pangalengan:{lat:-7.1800,lon:107.5700,elev:1450,lereng:12,tGrid:20.5,elevGrid:1200,hujan:[9,9,9.5,8.5,6,3.5,2.5,2,3,6,9,9.5],pohon:0.2,wdpa:[],ph:5.0},
  ciamis:{lat:-7.5000,lon:108.6000,elev:80,lereng:6,tGrid:26.4,elevGrid:150,hujan:[13,12,12,10,7,5,4,3,4.5,8,12,13],pohon:0.4,wdpa:[],ph:5.8},
  kuningan:{lat:-6.9000,lon:108.4200,elev:1100,lereng:35,tGrid:23.0,elevGrid:800,hujan:[11,10,10,8.5,6,3.5,2.5,2,3,6,10,11],pohon:0.85,wdpa:[{name:"Gunung Ciremai",desig:"Taman Nasional",desig_eng:"National Park",iucn_cat:"II",status:"Designated",mang_auth:"Balai TN Gunung Ciremai"}],ph:5.4},
  cikajang:{lat:-7.3600,lon:107.8000,elev:1300,lereng:30,tGrid:21.0,elevGrid:1100,hujan:[11,10,10.5,9,6.5,4,3,2.5,3.5,7,10.5,11],pohon:0.8,wdpa:[],ph:5.2}
};
function proyeksiTiruan(url){
  const fut=/start_date=2030/.test(url),out={daily:{time:[]}};
  const models=["MRI_AGCM3_2_S","EC_Earth3P_HR","MPI_ESM1_2_XR"];
  const y0=fut?2030:1995;
  for(let y=y0;y<y0+20;y++)for(let m=1;m<=12;m++)out.daily.time.push(`${y}-${String(m).padStart(2,"0")}-15`);
  models.forEach((md,i)=>{out.daily["temperature_2m_mean_"+md]=out.daily.time.map(()=>22+(fut?1.0+0.2*i:0));out.daily["precipitation_sum_"+md]=out.daily.time.map(d=>{const m=+d.slice(5,7);return(m>=6&&m<=9?60:250)*(fut?(m>=6&&m<=9?0.8:1.05):1);});});
  return out;
}
async function jalan(nama,opt={}){
  const K=KASUS[nama];
  const dom=new JSDOM(html,{runScripts:"outside-only",pretendToBeVisual:true,url:"https://agroforestri.informasiserangga.com/"+(opt.hash||`#titik=${K.lat.toFixed(5)},${K.lon.toFixed(5)}`+(opt.ada?"&ada="+opt.ada:""))});
  const w=dom.window,log=[];
  w.console.error=(...a)=>log.push(a.join(" "));
  w.fetch=async u=>{
    u=String(u);const ok=j=>({ok:true,status:200,json:async()=>j});
    if(u.startsWith("data/")){const f=path.join(ROOT,u.split("?")[0]);return ok(JSON.parse(fs.readFileSync(f,"utf8")));}
    if(u.includes("open-meteo.com/v1/elevation")){const n=new URL(u).searchParams.get("latitude").split(",").length;const e=[];for(let i=0;i<n;i++)e.push(K.elev+(i%7)*3);const d=0.001*2*111320;const dz=K.lereng/100*d/2;e[49]=K.elev;e[50]=K.elev+dz;e[51]=K.elev-dz;e[52]=K.elev;e[53]=K.elev;return ok({elevation:e});}
    if(u.includes("power.larc.nasa.gov")){const k=["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"],P={};k.forEach((m,i)=>P[m]=K.hujan[i]);return ok({properties:{parameter:{T2M:{ANN:K.tGrid},PRECTOTCORR:P}},geometry:{coordinates:[K.lon,K.lat,K.elevGrid]}});}
    if(u.includes("soilgrids"))return ok({properties:{layers:[{name:"phh2o",unit_measure:{d_factor:10},depths:[{values:{mean:K.ph*10}}]}]},wrb_class_name:"Andosols"});
    if(u.includes("planetarycomputer")){if(!jalan.c)jalan.c=0;jalan.c++;return ok({values:[jalan.c%10<K.pohon*10?10:40]});}
    if(u.includes("unep-wcmc"))return ok({features:K.wdpa.map(a=>({attributes:a}))});
    if(u.includes("api.gbif.org/v1/occurrence"))return ok({count:123,facets:[{counts:[]}]});
    if(u.includes("api.gbif.org/v1/species"))return ok({canonicalName:"X"});
    if(u.includes("nominatim"))return ok({address:{village:nama,county:"Kab",state:"Jawa Barat"}});
    if(u.includes("climate-api.open-meteo.com"))return ok(proyeksiTiruan(u));
    throw new Error("tak dikenal "+u);
  };
  w.ResizeObserver=undefined;
  jalan.c=0;
  w.eval(fs.readFileSync(path.join(ROOT,"app.js"),"utf8"));
  w.eval(fs.readFileSync(path.join(ROOT,"rancang.js"),"utf8"));
  await new Promise(r=>setTimeout(r,400));
  if(opt.aksi)await opt.aksi(w);
  await new Promise(r=>setTimeout(r,200));
  return{w,log};
}
const teks=(w,id)=>w.document.getElementById(id).textContent.replace(/\s+/g," ").trim();
module.exports={jalan,teks,KASUS};
if(require.main===module)(async()=>{
  let gagal=0;const cek=(c,m)=>{console.log((c?"  ok   ":"  GAGAL ")+m);if(!c)gagal++;};
  // 1. Replikasi hasil terbit: kopi monokultur Garut (Ciptaningtyas dkk. 2025): NPV 28,85 jt, IRR 23,13%, 10 th, 14%
  {const {w}=await jalan("cimenyan",{ada:"arabika"});const A=w.AF,RC=A.rancang;
    RC.rc.tahun=10;RC.rc.bunga=14;RC.rc.tetap=12211950;RC.rc.luas=1;
    const a=RC.ringkas(RC.arus([{id:"arabika",peran:"pokok",pop:1600}],{tanpaNaungan:true}));
    console.log("Replikasi Garut monokultur: NPV",Math.round(a.npv),"IRR",a.irr,"BCR",a.bcr,"BEP",a.bep);
    cek(Math.abs(a.npv-28851760)/28851760<0.25,"NPV monokultur mendekati angka terbit Rp28,85 juta (selisih "+Math.round((a.npv/28851760-1)*100)+"%)");
    cek(a.irr>0.18&&a.irr<0.30,"IRR monokultur mendekati 23,13%");
    // uji fungsi dasar
    const B=[0,0,100,100],C=[0,150,10,10];const n=RC.npv(B,C,0.1);cek(Math.abs(n-(-150/1.1+90/1.21+90/1.331))<1e-9,"rumus NPV");
    const ir=RC.irr(B,C);cek(Math.abs(RC.npv(B,C,ir))<1e-6,"IRR membuat NPV nol");
    cek(RC.balik(B,C)===3,"tahun balik modal");
  }
  // 2. Cimenyan, kebun kopi arabika
  {const {w,log}=await jalan("cimenyan",{ada:"arabika"});const A=w.AF,RC=A.rancang;
    const Lr=A.kandidat();const ara=A.nilai(A.tanaman("arabika"));
    console.log("\nCimenyan: arabika",ara.sc,ara.v,"| komponen:",RC.rc.komp.map(k=>k.id+":"+k.peran+":"+RC.popK(k)).join(", "));
    cek(ara.sc>=80,"arabika sangat cocok di 1.200 mdpl");
    cek(RC.rc.komp[0].id==="arabika"&&RC.rc.komp[0].lama,"tanaman pokok = arabika yang sudah ada");
    cek(RC.rc.komp.some(k=>k.peran==="penaung"),"ada penaung dalam rancangan awal");
    console.log("  naungan:",teks(w,"rcnaung"));console.log("  finansial:",teks(w,"rcfin"));console.log("  karbon:",teks(w,"rckarbon").slice(0,200));
    cek(!/NaN|undefined/.test(teks(w,"rancang")),"tidak ada NaN/undefined di bagian rancangan");
    cek(log.length===0,"tanpa galat JS "+log.join("|"));
    // proyeksi
    w.document.getElementById("pbtn").click();await new Promise(r=>setTimeout(r,300));
    console.log("  proyeksi:",teks(w,"pout").slice(0,300));
    cek(/\+1,2 °C/.test(teks(w,"pout")),"proyeksi suhu rata-rata 3 model +1,2 °C");
    cek(w.document.querySelectorAll(".proy").length>0,"nilai 2040-an tampil di daftar");
    console.log("  hash:",decodeURIComponent(w.location.hash));
  }
  // 3. Pangalengan teh
  {const {w,log}=await jalan("pangalengan",{ada:"teh"});const A=w.AF,RC=A.rancang;
    console.log("\nPangalengan: komponen",RC.rc.komp.map(k=>k.id+":"+k.peran+":"+RC.popK(k)).join(", "));
    console.log("  naungan:",teks(w,"rcnaung"));console.log("  finansial:",teks(w,"rcfin"));
    cek(!/NaN|undefined/.test(teks(w,"rancang")),"tanpa NaN");cek(log.length===0,"tanpa galat "+log.join("|"));}
  // 4. Ciamis dataran rendah
  {const {w,log}=await jalan("ciamis");const A=w.AF,RC=A.rancang;
    const kk=A.nilai(A.tanaman("kakao")),ar=A.nilai(A.tanaman("arabika"));
    console.log("\nCiamis: kakao",kk.sc,kk.v,"arabika",ar.sc,ar.v,"| komponen",RC.rc.komp.map(k=>k.id+":"+k.peran+":"+RC.popK(k)).join(", "));
    cek(kk.sc>=60,"kakao cocok di 80 mdpl");cek(ar.sc<40,"arabika tidak cocok di 80 mdpl");
    console.log("  finansial:",teks(w,"rcfin"));cek(log.length===0,"tanpa galat "+log.join("|"));}
  // 5. Kuningan TN Ciremai
  {const {w,log}=await jalan("kuningan",{ada:"arabika"});const A=w.AF,RC=A.rancang;
    console.log("\nKuningan (TN Gunung Ciremai): status",RC.rc.status,"komponen",RC.rc.komp.map(k=>k.id+":"+k.peran).join(", "));
    cek(RC.rc.status==="hk","status kawasan konservasi terisi dari WDPA");
    cek(!RC.rc.komp.some(k=>k.peran==="kayu"),"tanpa pohon kayu untuk dipanen");
    cek(/kemitraan konservasi/.test(teks(w,"izinbox")),"jalur kemitraan konservasi disebut");
    cek(log.length===0,"tanpa galat "+log.join("|"));}
  // 6. Cikajang hutan
  {const {w,log}=await jalan("cikajang");const A=w.AF,RC=A.rancang;
    console.log("\nCikajang (tutupan pohon 80%): arah",A.st.arah,"komponen",RC.rc.komp.map(k=>k.id+":"+k.peran+":"+RC.popK(k)).join(", "));
    cek(A.st.arah==="hutan","dianggap hutan");cek(RC.rc.komp[0].id==="_hutan","tegakan dipertahankan");
    console.log("  naungan:",teks(w,"rcnaung"));console.log("  karbon:",teks(w,"rckarbon").slice(0,160));
    // pilih status hutan lindung
    w.document.querySelector('#izinseg button[data-k="hl"]').click();await new Promise(r=>setTimeout(r,100));
    console.log("  izin:",teks(w,"izinbox").slice(0,400));
    cek(/Perhutani/.test(teks(w,"izinbox")),"catatan Perhutani/KHDPK untuk Jawa");
    cek(log.length===0,"tanpa galat "+log.join("|"));}
  // 7. Tautan bagikan memulihkan rancangan
  {const {w}=await jalan("cimenyan",{ada:"arabika"});const RC=w.AF.rancang;
    const inp=w.document.querySelector('#rctab input[data-f="harga"]');inp.value="20.000";inp.dispatchEvent(new w.Event("change",{bubbles:true}));await new Promise(r=>setTimeout(r,100));
    const h=w.location.hash;console.log("\nHash setelah ubah harga:",decodeURIComponent(h));
    const {w:w2}=await jalan("cimenyan",{hash:h});const k2=w2.AF.rancang.rc.komp[0];
    cek(k2.ubah&&k2.ubah.harga===20000,"harga 20.000 terbawa lewat tautan");
    cek(teks(w,"rcfin")===teks(w2,"rcfin"),"hasil finansial sama setelah dibuka dari tautan");}
  console.log(gagal?`\n${gagal} uji gagal`:"\nSemua uji lulus");process.exit(gagal?1:0);
})();
