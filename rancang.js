/* Rancang pola agroforestri, untung-rugi, karbon, proyeksi iklim, hama lintas tanaman, dan jalur izin lahan.
   Bagian dari agroforestri.informasiserangga.com. Memakai antarmuka window.AF dari app.js. */
(function(){
"use strict";
const AF=window.AF;if(!AF)return;
const {st,esc,fmt,dec,num}=AF;
const $=id=>document.getElementById(id);
let R=null;
const rc={komp:null,user:false,bunga:14,tahun:20,luas:1,tetap:0,status:"",statusUser:false,kunci:""};
const PERAN={pokok:"Tanaman pokok",ada:"Sudah ada",penaung:"Penaung",mpts:"Pohon serbaguna",kayu:"Pohon kayu",bawah:"Tanaman bawah",tambah:"Tambahan"};
const rp=v=>(v<0?"−":"")+"Rp"+fmt(Math.abs(v));
const jt=v=>{const a=Math.abs(v);return (v<0?"−":"")+(a>=1e9?dec(a/1e9,2)+" miliar":a>=1e6?dec(a/1e6,1)+" juta":fmt(a));};
const pct=v=>v==null||!isFinite(v)?"tidak ada":dec(v*100,1)+"%";
const J=id=>R&&R.jenis[id];
const EK=id=>{const j=J(id);return j&&j.ek;};

/* ---------- komponen awal ---------- */
function tajuk(id){const t=AF.tanaman(id);if(id==="_hutan")return 10;if(id==="_kebun")return 2;return (J(id)&&J(id).tajuk)||4;}
function pilihAwal(Lr){
  const P=AF.pilih(Lr),ada=AF.adaList(),kom=[];rc.otomatis=false;
  const bisa=p=>p&&R.jenis[p.id];
  if(st.arah==="hutan"){
    kom.push({id:"_hutan",peran:"ada",pop:200});
    const pk=ada.find(p=>bisa(p)&&p.jenis==="kebun"&&!p.tags.includes("mpts")&&J(p.id).pokok);
    ada.filter(p=>p.id!=="_hutan"&&bisa(p)&&p!==pk).forEach(p=>kom.push({id:p.id,peran:"ada",pop:p.jenis==="hutan"?150:50}));
    if(pk)kom.push({id:pk.id,peran:"pokok",pop:null,lama:true});
    else{const bawah=urutPokok(P.filter(x=>x.p.st>=3));if(bawah[0])kom.push({id:bawah[0].p.id,peran:"pokok",pop:null});}
    const m=P.filter(x=>x.p.tags.includes("mpts"))[0];if(m)kom.push({id:m.p.id,peran:"mpts",pop:16});
  }else{
    let pokok=ada.find(p=>bisa(p)&&p.jenis==="kebun"&&J(p.id).pokok);
    if(!pokok){const c=urutPokok(AF.PL().map(AF.nilai).filter(x=>"ab".includes(x.c)))[0];if(c){pokok=c.p;rc.otomatis=true;}}
    if(pokok)kom.push({id:pokok.id,peran:"pokok",pop:null,lama:ada.includes(pokok)});
    ada.filter(p=>bisa(p)&&(!pokok||p.id!==pokok.id)).forEach(p=>kom.push({id:p.id,peran:"ada",pop:p.jenis==="penaung"?200:p.jenis==="hutan"?50:25}));
    const sudah=new Set(kom.map(k=>k.id));
    const pen=P.filter(x=>x.p.jenis==="penaung"&&!sudah.has(x.p.id)).sort((a,b)=>(a.p.kons==="invasif")-(b.p.kons==="invasif")||b.sc-a.sc)[0];
    if(pen&&!kom.some(k=>AF.tanaman(k.id)&&AF.tanaman(k.id).jenis==="penaung"))kom.push({id:pen.p.id,peran:"penaung",pop:200});
    P.filter(x=>x.p.tags.includes("mpts")&&!sudah.has(x.p.id)&&EK(x.p.id)&&EK(x.p.id).hasil).slice(0,2).forEach(x=>kom.push({id:x.p.id,peran:"mpts",pop:16}));
    sesuaikanPenaung(kom);
    if(!lindung()){const k=P.filter(x=>x.p.jenis==="hutan"&&!sudah.has(x.p.id)&&EK(x.p.id)&&EK(x.p.id).kayu).sort((a,b)=>(a.p.kons==="asli"?0:1)-(b.p.kons==="asli"?0:1)||b.sc-a.sc)[0];if(k)kom.push({id:k.p.id,peran:"kayu",pop:25});}
    sesuaikanPenaung(kom);
  }
  return kom;
}
/* tanaman pokok: utamakan tanaman perkebunan utama (strata 3 – 4) sebelum tanaman lantai */
function urutPokok(P){return P.filter(x=>x.p.jenis==="kebun"&&!x.p.tags.includes("mpts")&&x.p.st>=3&&J(x.p.id).pokok).sort((a,b)=>(a.p.st>=5)-(b.p.st>=5)||b.sc-a.sc);}
function targetNaungan(p){return/arabika|robusta/.test(p.id)?0.4:p.teduhOpt>=3?0.4:p.teduh>=3?0.3:0.2;}
/* populasi penaung diatur agar tutupan tajuk di atas tanaman pokok mendekati sasaran */
function sesuaikanPenaung(kom){
  const pk=kom.find(k=>k.peran==="pokok"),pn=kom.find(k=>k.peran==="penaung");if(!pk||!pn)return;
  const p=AF.tanaman(pk.id),tg=targetNaungan(p);
  let a=0;kom.forEach(k=>{const q=AF.tanaman(k.id);if(!q||k===pn||k===pk||q.st>=p.st)return;a+=(k.pop||0)*Math.PI*Math.pow(tajuk(k.id)/2,2);});
  const perlu=-Math.log(1-tg)*1e4-a,lp=Math.PI*Math.pow(tajuk(pn.id)/2,2);
  pn.pop=Math.max(50,Math.min(400,Math.round(perlu/lp/10)*10));
}
const pokokK=()=>rc.komp&&rc.komp.find(k=>k.peran==="pokok");
function popPokokAwal(){
  const k=pokokK();if(!k)return 0;
  const full=J(k.id).pokok||1000;
  const lain=rc.komp.filter(x=>x!==k&&x.id!=="_hutan"&&AF.tanaman(x.id)&&AF.tanaman(x.id).st<AF.tanaman(k.id).st).reduce((a,x)=>a+(x.pop||0),0);
  return Math.max(Math.round(full*0.5),full-lain);
}
const popK=k=>k.pop!=null?k.pop:k.peran==="pokok"?popPokokAwal():0;

/* ---------- naungan ---------- */
/* tutupan tajuk di atas strata s, dengan anggapan tajuk tersebar acak: 1 − e^(−Σ n·luas tajuk / 10.000) */
function tutupan(s,kecuali){
  let a=0;rc.komp.forEach(k=>{const p=AF.tanaman(k.id);if(!p||k===kecuali||p.st>=s)return;a+=popK(k)*Math.PI*Math.pow(tajuk(k.id)/2,2);});
  return 1-Math.exp(-a/1e4);
}
function faktorNaungan(k,cv){
  const p=AF.tanaman(k.id),e=EK(k.id)||{};
  const m=e.naungan||(p.teduhOpt>=3?"tahan":p.teduh!=null&&p.teduh<=1?"matahari":"sedang");
  if(cv<0.05)return{f:1,m};
  /* kopi: hasil tidak turun sampai naungan ± 50% (Soto-Pinto dkk. 2000); jenis lain: tidak turun sampai sasaran naungannya */
  let f;
  if(m==="kopi")f=cv<=0.5?1:1-(cv-0.5)/0.3*0.45;
  else if(m==="matahari")f=1-0.8*cv;
  else{const tg=m==="tahan"?Math.max(0.5,targetNaungan(p)):targetNaungan(p);f=cv<=tg?1:1-(cv-tg)/(1-tg)*0.6;}
  return{f:Math.max(0.3,Math.min(1,f)),m};
}

/* ---------- arus kas ---------- */
function par(k){
  const e=EK(k.id)||{},u=k.ubah||{};
  return{...e,hasil:u.hasil!=null?u.hasil:e.hasil,harga:u.harga!=null?u.harga:e.harga,
    kayu:e.kayu?{...e.kayu,vol:u.vol!=null?u.vol:e.kayu.vol,hasil:u.vol!=null&&e.kayu.hasil!=null?u.vol:e.kayu.hasil,harga:u.harga!=null?u.harga:e.kayu.harga}:null};
}
function arus(kom,opt){
  const N=rc.tahun,B=new Array(N+1).fill(0),C=new Array(N+1).fill(0),rinci=[];
  kom.forEach(k=>{
    if(k.id==="_hutan"||k.id==="_kebun")return;
    const n=opt.pop?opt.pop(k):popK(k),e=par(k);if(!n)return;
    const p=AF.tanaman(k.id),cv=opt.tanpaNaungan?0:tutupan(p.st,k),yf=faktorNaungan(k,cv).f;
    let bb=0,cc=0;
    const lama=k.lama||k.peran==="ada";/* tanaman yang sudah ada: tanpa biaya tanam, langsung berproduksi */
    for(let t=1;t<=N;t++){
      let c=0,b=0;
      if(e.profil){const i=lama?e.profil.length-1:Math.min(t,e.profil.length)-1;c=n*e.profil[i];}
      else c=n*((t===1&&!lama?(e.tanam||0):0)+(e.rawat||0));
      if(e.hasil){const umur=lama?99:t,fr=e.kurva?e.kurva[Math.min(umur,e.kurva.length)-1]:umur<e.mulai?0:umur>=e.penuh?1:(umur-e.mulai+1)/(e.penuh-e.mulai+1);b=n*e.hasil*fr*(e.harga||0)*yf;}
      if(e.kayu&&!opt.tanpaKayu&&t%e.kayu.rotasi===0){b+=n*(e.kayu.vol!=null?e.kayu.vol:e.kayu.hasil||0)*(e.kayu.harga||0);if(t<N)c+=n*(e.tanam||0);}
      b*=opt.fB||1;c*=opt.fC||1;
      B[t]+=b;C[t]+=c;bb+=b;cc+=c;
    }
    rinci.push({k,n,yf,cv,b:bb,c:cc});
  });
  for(let t=1;t<=N;t++)C[t]+=(rc.tetap||0);
  return{B,C,rinci};
}
function npv(B,C,r){let s=0;for(let t=1;t<B.length;t++)s+=(B[t]-C[t])/Math.pow(1+r,t);return s;}
function pv(X,r){let s=0;for(let t=1;t<X.length;t++)s+=X[t]/Math.pow(1+r,t);return s;}
function irr(B,C){
  const f=r=>npv(B,C,r);let lo=-0.9,hi=3,flo=f(lo),fhi=f(hi);
  if(!(flo>0&&fhi<0))return null;
  for(let i=0;i<100;i++){const m=(lo+hi)/2,fm=f(m);if(fm>0)lo=m;else hi=m;}
  return(lo+hi)/2;
}
function balik(B,C){let s=0;for(let t=1;t<B.length;t++){s+=B[t]-C[t];if(s>=0)return t;}return null;}
function ringkas(a){
  const r=rc.bunga/100,L=rc.luas;
  const B=a.B.map(v=>v*L),C=a.C.map(v=>v*L);
  const pb=pv(B,r),pc=pv(C,r);
  return{B,C,npv:pb-pc,bcr:pc>0?pb/pc:null,irr:irr(B,C),bep:balik(B,C),tb:B.reduce((x,y)=>x+y,0),tc:C.reduce((x,y)=>x+y,0)};
}

/* ---------- karbon ---------- */
function karbon(){
  const k=pokokK();
  if(st.arah==="hutan")return{mode:"hutan"};
  if(!k)return null;
  const cv=tutupan(AF.tanaman(k.id).st,k),pohon=rc.komp.filter(x=>x!==k&&AF.tanaman(x.id)&&AF.tanaman(x.id).st<AF.tanaman(k.id).st&&popK(x)>0).length;
  const f=Math.min(1,cv/0.5)*(pohon>=3?1:pohon===2?0.85:pohon===1?0.7:0);
  const c=52+30*f;
  return{mode:"kebun",cv,pohon,c,beda:c-52,laju:pohon>=3?0.9:pohon>0?0.6:0};
}

/* ---------- tampilan ---------- */
function opsiTambah(){
  const ada=new Set(rc.komp.map(k=>k.id));
  const g=(j,l)=>`<optgroup label="${esc(l)}">${AF.PL().filter(p=>p.jenis===j&&!ada.has(p.id)&&R.jenis[p.id]).sort((a,b)=>a.nm.localeCompare(b.nm,"id")).map(p=>`<option value="${esc(p.id)}">${esc(p.nm)}</option>`).join("")}</optgroup>`;
  return`<option value="">Tambah tanaman ke rancangan…</option>`+g("kebun","Tanaman perkebunan")+g("penaung","Penaung")+g("hutan","Pohon hutan");
}
function peranBaru(p){return p.jenis==="penaung"?"penaung":p.jenis==="hutan"?"kayu":p.tags.includes("mpts")?"mpts":(pokokK()?"bawah":"pokok");}
function tabel(){
  const rows=rc.komp.map((k,i)=>{
    const p=AF.tanaman(k.id),e=par(k),j=J(k.id)||{};
    const nm=p?p.nm:k.id,ek=EK(k.id)||{};
    let hasil="",harga="";
    const aktif=k.id!=="_hutan"&&k.id!=="_kebun";
    if(aktif&&e.hasil){hasil=`<input class="ni" data-i="${i}" data-f="hasil" inputmode="decimal" value="${dec(e.hasil,e.hasil<10?1:0)}" aria-label="Hasil ${esc(nm)} per pohon per tahun"> <span class="cnt">${esc(e.sat)} ${esc(e.prod)}/pohon/th</span>`;harga=`<input class="ni" data-i="${i}" data-f="harga" inputmode="numeric" value="${fmt(e.harga||0)}" aria-label="Harga ${esc(nm)} per ${esc(e.sat)}"> <span class="cnt">Rp/${esc(e.sat)}</span>`;}
    else if(aktif&&e.kayu){hasil=`<input class="ni" data-i="${i}" data-f="vol" inputmode="decimal" value="${dec(e.kayu.vol!=null?e.kayu.vol:e.kayu.hasil,e.kayu.vol!=null?2:0)}" aria-label="Hasil ${esc(nm)} per pohon saat panen"> <span class="cnt">${e.kayu.vol!=null?"m³":esc(e.kayu.sat||"")}/pohon, daur ${e.kayu.rotasi} th</span>`;harga=`<input class="ni" data-i="${i}" data-f="harga" inputmode="numeric" value="${fmt(e.kayu.harga||0)}" aria-label="Harga ${esc(nm)}"> <span class="cnt">Rp/${e.kayu.vol!=null?"m³":"kg"}</span>`;}
    else hasil=`<span class="cnt">${k.id==="_hutan"?"Tegakan dipertahankan, tidak dipanen":ek.jasa?"Tanpa pendapatan langsung; jasa naungan, mulsa, atau perlindungan":"Belum ada angka"}</span>`;
    const tag=aktif&&(ek.est&&!(k.ubah&&(k.ubah.harga!=null||k.ubah.hasil!=null)))?` <span class="tag t-est">perkiraan</span>`:aktif&&k.ubah&&Object.keys(k.ubah).length?` <span class="tag t-live">angka Anda</span>`:"";
    return`<tr><td><b>${esc(nm)}</b>${tag}<br><span class="cnt">${esc(PERAN[k.peran]||"")}${p?" · "+esc(AF.STR[p.st].nm.toLowerCase()):""} · tajuk ± ${dec(tajuk(k.id),0)} m</span></td>
<td><input class="ni" data-i="${i}" data-f="pop" inputmode="numeric" value="${fmt(popK(k))}" aria-label="Populasi ${esc(nm)} per hektare"> <span class="cnt">/ha</span></td>
<td>${hasil}</td><td>${harga}</td><td><button type="button" class="x" data-del="${i}" aria-label="Hapus ${esc(nm)} dari rancangan">×</button></td></tr>`;
  }).join("");
  $("rctab").innerHTML=`<tr><th>Komponen</th><th>Populasi</th><th>Hasil saat produksi penuh</th><th>Harga</th><th></th></tr>`+rows;
  $("rcsel").innerHTML=opsiTambah();
}
function hitung(){
  if(!rc.komp)return;
  const k=pokokK();
  /* naungan */
  const N=[];
  if(k){const p=AF.tanaman(k.id),cv=tutupan(p.st,k),fn=faktorNaungan(k,cv);let tgtx="";
    const tgt=/arabika|robusta/.test(k.id)?"Anjuran naungan kopi 30 – 50% menurut Kementan":p.teduhOpt>=3?"Tumbuh terbaik bila ternaungi menurut EcoCrop; sasaran ± 40%":p.teduh>=3?"Tahan naungan ringan menurut EcoCrop; sasaran ± 30%":"Butuh banyak cahaya menurut EcoCrop; sasaran di bawah 20%";
    const cls=fn.f>=0.98?"ok":fn.f>=0.8?"warn":"no";
    if(fn.f<0.8&&st.arah==="hutan")tgtx=" Tanam di celah atau bukaan tajuk; penjarangan tegakan hanya bila diizinkan pengelola kawasan.";
    N.push(`<div><span>Tutupan tajuk di atas ${esc(p.nm.toLowerCase())}</span><b class="${cls}">${Math.round(cv*100)}%</b><span>${esc(tgt)}${fn.f<0.98?`; hasil per pohon diperkirakan turun ke ${Math.round(fn.f*100)}%.`:""}${esc(tgtx)}</span></div>`);}
  if(k){const p=AF.tanaman(k.id),n=AF.nilai(p),y=st.proyeksi?AF.nilaiProyeksi(p):null;
    if(n.sc!=null)N.unshift(`<div><span>Kecocokan ${esc(p.nm.toLowerCase())} di titik ini</span><b class="${n.sc>=60?"ok":n.sc>=40?"warn":"no"}">${n.sc}</b><span>${esc(n.v)}${y&&y.sc!=null?`; 2040-an ${y.sc} (${esc(y.v.toLowerCase())})`:st.proyeksi?"":". Tekan Hitung proyeksi untuk nilai 2040-an"}</span></div>`);}
  const tot=tutupan(9);
  N.push(`<div><span>Tutupan tajuk total</span><b>${Math.round(tot*100)}%</b><span>Saat semua pohon dewasa, dengan anggapan tajuk tersebar acak</span></div>`);
  const nPohon=rc.komp.filter(x=>AF.tanaman(x.id)&&AF.tanaman(x.id).st<=3&&x.id!=="_hutan").reduce((a,x)=>a+popK(x),0);
  N.push(`<div><span>Pohon per hektare</span><b>${fmt(nPohon)}</b><span>Strata tajuk tengah ke atas, di luar tegakan yang ada</span></div>`);
  $("rcnaung").innerHTML=N.join("");
  denah();
  /* finansial */
  const tanpaKayu=lindung();
  const af=ringkas(arus(rc.komp,{tanpaKayu}));
  let mono=null;
  if(k&&st.arah!=="hutan"){const full=J(k.id).pokok||popK(k);mono=ringkas(arus([{...k,pop:full}],{tanpaNaungan:true,tanpaKayu}));}
  if(!af.tb&&!af.tc){$("rcfin").innerHTML=`<p class="lead2">Belum ada tanaman dalam rancangan yang bisa dihitung untung-ruginya. Tambahkan tanaman lewat daftar di atas.</p>`;$("rcsens").innerHTML="";$("rcchart").innerHTML="";$("rcnote").innerHTML="";karbonTampil();hamaLintas();rc.terakhir=null;return;}
  const sel=(l,a,b)=>`<tr><th>${l}</th><td>${a}</td>${mono?`<td>${b}</td>`:""}</tr>`;
  const f=(v,fn)=>v==null?"tidak ada":fn(v);
  $("rcfin").innerHTML=`<div class="tw"><table class="ds fin"><tr><th></th><th>Rancangan agroforestri</th>${mono?`<th>${esc(AF.tanaman(k.id).nm)} monokultur</th>`:""}</tr>
${sel("NPV",f(af.npv,v=>rp(Math.round(v))),mono&&f(mono.npv,v=>rp(Math.round(v))))}
${sel("B/C",f(af.bcr,v=>dec(v,2)),mono&&f(mono.bcr,v=>dec(v,2)))}
${k&&k.lama?sel("IRR dan balik modal","tidak dihitung, kebun sudah berproduksi; lihat selisih di bawah",mono&&"tidak dihitung"):sel("IRR",pct(af.irr),mono&&pct(mono.irr))+sel("Balik modal",f(af.bep,v=>"tahun ke-"+v),mono&&f(mono.bep,v=>"tahun ke-"+v))}
${sel(`Pendapatan kotor ${rc.tahun} tahun`,"Rp"+jt(af.tb),mono&&"Rp"+jt(mono.tb))}
${sel(`Biaya ${rc.tahun} tahun`,"Rp"+jt(af.tc),mono&&"Rp"+jt(mono.tc))}</table></div>`+(mono?tambahan(af,mono):"");
  const s1=ringkas(arus(rc.komp,{tanpaKayu,fB:0.8})),s3=ringkas(arus(rc.komp,{tanpaKayu,fC:1.2}));
  $("rcsens").innerHTML=`<h3 style="margin-top:20px">Kepekaan</h3><p class="lead2">NPV rancangan agroforestri bila harga atau hasil turun 20%: <b>${rp(Math.round(s1.npv))}</b>. Bila biaya naik 20%: <b>${rp(Math.round(s3.npv))}</b>. ${s1.npv<0||s3.npv<0?"Rancangan ini rentan; periksa kembali harga dan biaya setempat.":s1.npv>0&&s3.npv>0?"NPV tetap positif pada kedua keadaan itu.":""}</p>`;
  grafik(af,mono);
  /* catatan */
  const est=rc.komp.some(x=>(EK(x.id)||{}).est&&!(x.ubah&&(x.ubah.harga!=null||x.ubah.hasil!=null))&&(EK(x.id).hasil||EK(x.id).kayu));
  $("rcnote").innerHTML=[
    est?"Angka bertanda perkiraan belum berasal dari survei; ganti dengan hasil dan harga setempat agar NPV dapat dipakai untuk keputusan.":"",
    tanpaKayu?"Status lahan lindung atau konservasi dipilih, jadi panen kayu tidak dihitung; pohon tetap dipertahankan.":"",
    rc.komp.some(x=>(x.peran==="ada"||x.lama)&&x.id[0]!=="_")?"Tanaman yang sudah ada dihitung tanpa biaya tanam dan langsung berproduksi, jadi angka menunjukkan untung-rugi setelah pohon baru ditambahkan.":"",
    mono?"Monokultur dihitung dengan populasi penuh tanpa naungan dan hasil per pohon yang sama; di lapangan kebun tanpa naungan bisa lebih tinggi hasilnya pada tahun awal, tetapi lebih rentan kekeringan dan erosi.":""
  ].filter(Boolean).map(t=>`<li>${esc(t)}</li>`).join("");
  karbonTampil();hamaLintas();
  rc.terakhir={af,mono};
}
/* selisih arus kas rancangan terhadap monokultur: apakah menambah pohon menguntungkan? */
function tambahan(af,mono){
  const B=af.B.map((v,i)=>Math.max(0,(v-af.C[i])-(mono.B[i]-mono.C[i]))),C=af.B.map((v,i)=>Math.max(0,(mono.B[i]-mono.C[i])-(v-af.C[i])));
  const r=rc.bunga/100,d=npv(B,C,r),ir=irr(B,C);
  const k=pokokK(),lama=k&&k.lama;
  return`<p class="lead2" style="margin-top:12px"><b>Selisih dengan monokultur.</b> ${d>=0?`Menambah pohon menaikkan NPV sebesar <b>${rp(Math.round(d))}</b>`:`Menambah pohon menurunkan NPV sebesar <b>${rp(Math.round(-d))}</b>`}${ir!=null?` (IRR tambahan ${pct(ir)})`:""} selama ${rc.tahun} tahun${lama?", dibanding membiarkan kebun yang ada tanpa pohon":""}. Manfaat lain seperti karbon, air, dan tanah tidak masuk angka ini.</p>`;
}
function grafik(af,mono){
  const N=rc.tahun,W=720,H=220,pad=46;
  const cum=a=>{let s=0;return a.B.map((b,i)=>i===0?0:(s+=b-a.C[i]));};
  const A=cum(af),M=mono?cum(mono):null,all=A.concat(M||[]);
  const mx=Math.max(...all,1),mn=Math.min(...all,0),y=v=>pad/2+(H-pad)*(mx-v)/(mx-mn||1),x=t=>pad+(W-pad-10)*t/N;
  const line=(a,c,d)=>`<path d="${a.map((v,t)=>`${t?"L":"M"}${x(t).toFixed(1)} ${y(v).toFixed(1)}`).join(" ")}" fill="none" stroke="${c}" stroke-width="3" ${d?'stroke-dasharray="6 5"':""}/>`;
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Arus kas kumulatif">`;
  s+=`<line x1="${pad}" x2="${W-10}" y1="${y(0)}" y2="${y(0)}" stroke="currentColor" stroke-opacity=".35"/>`;
  [mx,mn].forEach(v=>{if(v)s+=`<text x="${pad-6}" y="${y(v)+4}" text-anchor="end" font-size="12" fill="currentColor">${jt(v)}</text>`;});
  for(let t=0;t<=N;t+=5)s+=`<text x="${x(t)}" y="${H-6}" text-anchor="middle" font-size="12" fill="currentColor">th ${t}</text>`;
  s+=line(A,"var(--leaf)");if(M)s+=line(M,"var(--ochre)",true);
  s+=`</svg>`;
  $("rcchart").innerHTML=`<h3 style="margin-top:20px">Arus kas kumulatif (Rp, ${dec(rc.luas,rc.luas%1?2:0)} ha)</h3><p class="lead2" style="margin:4px 0 0"><span style="color:var(--leaf);font-weight:700">Garis hijau</span>: rancangan agroforestri.${M?` <span style="color:var(--ochre);font-weight:700">Garis putus-putus</span>: monokultur.`:""}</p>`+s;
}
function denah(){
  const S=30,W=360,sk=W/S;let s=`<svg viewBox="0 0 ${W} ${W}" role="img" aria-label="Denah contoh petak 30 × 30 m"><rect width="${W}" height="${W}" fill="var(--panel)"/>`;
  const urut=rc.komp.slice().filter(k=>AF.tanaman(k.id)).sort((a,b)=>AF.tanaman(b.id).st-AF.tanaman(a.id).st);
  const warna={pokok:"#3f8a55",ada:"#8aa596",penaung:"#0e6f6a",mpts:"#c98a1c",kayu:"#7a5326",bawah:"#5aa86e",tambah:"#5aa86e"};
  const leg=[];
  urut.forEach((k,ix)=>{
    const n=popK(k);if(!n)return;const d=Math.sqrt(1e4/n),r=Math.max(1.5,tajuk(k.id)/2*sk),c=warna[k.peran]||"#5aa86e";
    const off=(ix*0.37%1)*d;let cnt=0;
    for(let yy=off/2;yy<S;yy+=d)for(let xx=(off+((Math.round(yy/d))%2?d/2:0))%d;xx<S;xx+=d){cnt++;
      s+=AF.tanaman(k.id).st>=4?`<circle cx="${xx*sk}" cy="${yy*sk}" r="${Math.min(r,d*sk/2)}" fill="${c}" fill-opacity=".85"/>`:`<circle cx="${xx*sk}" cy="${yy*sk}" r="${r}" fill="${c}" fill-opacity=".35" stroke="${c}" stroke-width="2"/><circle cx="${xx*sk}" cy="${yy*sk}" r="2.5" fill="${c}"/>`;}
    leg.push(`<li><i style="background:${c}"></i>${esc(AF.tanaman(k.id).nm)}: ${fmt(n)}/ha, jarak ± ${dec(d,1)} m</li>`);
  });
  s+=`</svg>`;
  $("denah").innerHTML=s+`<ul class="leg">${leg.join("")}</ul><p class="cnt">Denah skematis petak 30 × 30 m: lingkaran menunjukkan tajuk dewasa, titik kecil batang. Pohon di lereng sebaiknya mengikuti kontur.</p>`;
}
function karbonTampil(){
  const K=karbon(),el=$("rckarbon");
  if(!K){el.innerHTML=`<p class="lead2">Pilih tanaman pokok untuk menaksir karbon.</p>`;return;}
  if(K.mode==="hutan"){el.innerHTML=`<p class="lead2">Menanam di bawah tegakan tanpa menebang mempertahankan sebagian besar karbon hutan. Sebagai pembanding, rata-rata karbon tersimpan hutan primer ± 262 Mg C/ha dan hutan sekunder muda ± 96 Mg C/ha, sedangkan kebun kopi monokultur ± 52 Mg C/ha (van Noordwijk dkk. 2002, Sumberjaya). Membuka tegakan untuk kebun melepaskan selisih itu.</p>`;return;}
  const L=rc.luas;
  el.innerHTML=`<div class="sum"><div><span>Karbon tersimpan rata-rata per daur</span><b>± ${fmt(K.c)} Mg C/ha</b><span>Monokultur ± 52, multistrata ± 82 Mg C/ha</span></div>
<div><span>Tambahan dibanding monokultur</span><b>± ${fmt(K.beda*3.67*L)} t CO₂e</b><span>${dec(K.beda,0)} Mg C/ha × 3,67 × ${dec(L,L%1?2:0)} ha</span></div>
<div><span>Penambahan karbon di atas tanah</span><b>± ${dec(K.laju,1)} Mg C/ha/th</b><span>${K.pohon>=3?"Kopi multistrata":K.pohon>0?"Kopi bernaungan":"Tanpa pohon naungan"}, Sumberjaya</span></div></div>
<p class="lead2">Taksiran kasar: angka acuan berasal dari lanskap kopi Sumberjaya, Lampung (van Noordwijk dkk. 2002; ICRAF). Rancangan ditempatkan di antara kopi monokultur dan multistrata menurut tutupan tajuk (${Math.round(K.cv*100)}%) dan jumlah jenis pohon (${K.pohon}). Untuk perdagangan karbon perlu pengukuran lapangan dengan metode yang diakui.</p>`;
}
function hamaLintas(){
  const m={},b={};
  rc.komp.forEach(k=>{const p=AF.tanaman(k.id);if(!p||!p.pe)return;
    p.pe.forEach(x=>{if(!x.sci)return;(m[x.sci]=m[x.sci]||{n:x.n,t:[]}).t.push(p.nm);});
    p.be.forEach(x=>{if(!x.sci)return;(b[x.sci]=b[x.sci]||{n:x.n,t:[]}).t.push(p.nm);});});
  const dua=Object.entries(m).filter(([,v])=>v.t.length>1),db=Object.entries(b).filter(([,v])=>v.t.length>1);
  const li=([s,v])=>`<li>${esc(v.n)} (<i>${esc(s)}</i>): ${esc(AF.sebut(v.t.map(x=>({nm:x}))))}</li>`;
  $("hamalintas").innerHTML=`<h3 style="margin-top:28px">Hama dan serangga bermanfaat lintas tanaman dalam rancangan</h3>`+
   (dua.length?`<p class="lead2">Hama berikut menyerang lebih dari satu tanaman dalam rancangan, jadi populasinya bisa berpindah antartanaman. Pantau bersamaan atau ganti salah satu jenis.</p><ul class="lead2">${dua.map(li).join("")}</ul>`:`<p class="lead2">Tidak ada hama dalam daftar yang menyerang dua tanaman rancangan sekaligus.</p>`)+
   (db.length?`<p class="lead2">Serangga bermanfaat yang terbantu oleh lebih dari satu tanaman:</p><ul class="lead2">${db.map(li).join("")}</ul>`:"");
}

/* ---------- proyeksi iklim ---------- */
const MODEL=["MRI_AGCM3_2_S","EC_Earth3P_HR","MPI_ESM1_2_XR"];
async function ambilProyeksi(){
  const L=st.lok;if(!L)return;
  const btn=$("pbtn");btn.disabled=true;$("pstat").textContent="Mengambil keluaran tiga model iklim dari Open-Meteo…";
  const u=(a,b)=>`https://climate-api.open-meteo.com/v1/climate?latitude=${L.lat.toFixed(4)}&longitude=${L.lon.toFixed(4)}&start_date=${a}&end_date=${b}&models=${MODEL.join(",")}&daily=temperature_2m_mean,precipitation_sum`;
  try{
    const get=async x=>{const ac=new AbortController(),t=setTimeout(()=>ac.abort(),45000);try{const r=await fetch(x,{signal:ac.signal});if(!r.ok)throw new Error("HTTP "+r.status);return await r.json();}finally{clearTimeout(t);}};
    const [b,f]=await Promise.all([get(u("1995-01-01","2014-12-31")),get(u("2030-01-01","2049-12-31"))]);
    if(st.lok!==L)return;
    const olah=(j,m)=>{const T=j.daily["temperature_2m_mean_"+m],P=j.daily["precipitation_sum_"+m],tm=j.daily.time;if(!T)return null;
      let ts=0,tn=0;const pm=new Array(12).fill(0),th=new Set();
      tm.forEach((d,i)=>{if(T[i]!=null){ts+=T[i];tn++;}if(P[i]!=null){pm[+d.slice(5,7)-1]+=P[i];th.add(d.slice(0,4));}});
      const ny=th.size||1;return{t:ts/tn,p:pm.map(v=>v/ny)};};
    const hasil=MODEL.map(m=>{const x=olah(b,m),y=olah(f,m);return x&&y?{m,dT:y.t-x.t,r:x.p.map((v,i)=>v>1?Math.min(1.6,Math.max(0.5,y.p[i]/v)):1),dP:y.p.reduce((a,c)=>a+c,0)/x.p.reduce((a,c)=>a+c,0)}:null;}).filter(Boolean);
    if(!hasil.length)throw new Error("data model kosong");
    const n=hasil.length,dT=hasil.reduce((a,h)=>a+h.dT,0)/n,rasio=new Array(12).fill(0).map((_,i)=>hasil.reduce((a,h)=>a+h.r[i],0)/n),dP=hasil.reduce((a,h)=>a+h.dP,0)/n;
    st.proyeksi={dT,rasio,dP,n,label:"2040-an",model:hasil.map(h=>`${h.m.replace(/_/g,"-")}: ${h.dT>=0?"+":""}${dec(h.dT)} °C, hujan ${h.dP>=1?"+":""}${dec((h.dP-1)*100,0)}%`)};
    AF.render();
  }catch(e){$("pstat").textContent="Proyeksi tidak dapat diambil sekarang ("+e.message+"). Coba lagi beberapa saat lagi.";}
  finally{btn.disabled=false;}
}
function proyeksiTampil(Lr){
  const P=st.proyeksi,el=$("pout");
  $("pbtn").textContent=P?"Hitung ulang proyeksi":"Hitung proyeksi 2030 – 2049";
  if(!P){el.innerHTML="";if(!$("pbtn").disabled)$("pstat").textContent="";return;}
  $("pstat").textContent="";
  const T=AF.suhu(AF.E()),H=AF.hujanTahunan();
  const turun=Lr.filter(x=>x.sc!=null&&x.c!=="x"&&"abc".includes(x.c)).map(x=>({x,y:AF.nilaiProyeksi(x.p)})).filter(o=>o.y&&o.y.sc!=null);
  const adaP=AF.adaList().filter(p=>p.ec||p.perkiraan).map(p=>({p,x:AF.nilai(p),y:AF.nilaiProyeksi(p)})).filter(o=>o.x.sc!=null&&o.y&&o.y.sc!=null);
  const rugi=turun.filter(o=>o.y.sc-o.x.sc<=-10).sort((a,b)=>(a.y.sc-a.x.sc)-(b.y.sc-b.x.sc)).slice(0,6);
  const untung=turun.filter(o=>o.y.sc-o.x.sc>=10).slice(0,4);
  el.innerHTML=`<div class="sum"><div><span>Perubahan suhu</span><b>${P.dT>=0?"+":""}${dec(P.dT)} °C</b><span>${T!=null?`Dari ± ${dec(T)} °C menjadi ± ${dec(T+P.dT)} °C di titik ini`:""}</span></div>
<div><span>Perubahan hujan tahunan</span><b>${P.dP>=1?"+":""}${dec((P.dP-1)*100,0)}%</b><span>${H!=null?`± ${fmt(H)} menjadi ± ${fmt(H*P.dP)} mm/th`:""}</span></div>
<div><span>Model</span><b>${P.n} model</b><span>${esc(P.model.join("; "))}</span></div></div>
${adaP.length?`<p class="lead2"><b>Tanaman yang sudah ada.</b> ${adaP.map(o=>`${esc(o.p.nm)} ${o.x.sc} → ${o.y.sc} (${esc(o.y.v.toLowerCase())})`).join("; ")}.</p>`:""}
${rugi.length?`<p class="lead2"><b>Kecocokan turun.</b> ${rugi.map(o=>`${esc(o.x.p.nm)} ${o.x.sc} → ${o.y.sc}`).join("; ")}.</p>`:`<p class="lead2">Tidak ada tanaman yang cocok sekarang yang nilainya turun 10 poin atau lebih.</p>`}
${untung.length?`<p class="lead2"><b>Kecocokan naik.</b> ${untung.map(o=>`${esc(o.x.p.nm)} ${o.x.sc} → ${o.y.sc}`).join("; ")}.</p>`:""}
<p class="cnt">Selisih 1995 – 2014 dan 2030 – 2049 dari model CMIP6 HighResMIP (mendekati RCP8.5, skenario emisi tinggi) yang diturunkan skalanya ke 10 km oleh Open-Meteo, lalu ditambahkan ke iklim NASA POWER titik ini. Nilai 2040-an juga tampil di daftar tanaman. Proyeksi satu skenario, bukan ramalan.</p>`;
}

/* ---------- status lahan dan izin ---------- */
const STATUS={
  milik:"Lahan milik atau hak",
  hp:"Kawasan hutan produksi",
  hl:"Kawasan hutan lindung",
  hk:"Kawasan konservasi"
};
const lindung=()=>rc.status==="hl"||rc.status==="hk";
const diJawa=()=>st.lok&&st.lok.lat<-5.5&&st.lok.lat>-9&&st.lok.lon>105&&st.lok.lon<115;
function izinTampil(){
  const box=$("izinseg");
  if(!rc.statusUser){const k=st.env.kawasan;
    if(k&&k.di.length){const d=(k.di[0].desig||"")+" "+(k.di[0].desig_eng||"");rc.status=/lindung|protection forest/i.test(d)?"hl":"hk";}
    else if(!rc.status)rc.status="";}
  box.innerHTML=Object.entries(STATUS).map(([k,n])=>`<button type="button" aria-pressed="${k===rc.status}" data-k="${k}">${esc(n)}</button>`).join("");
  const B=[];const s=rc.status;
  if(!s)B.push("<li>Pilih status lahan. Status kawasan hutan negara tidak bisa dibaca otomatis karena peta kawasan hutan Kementerian Kehutanan belum tersedia sebagai layanan terbuka; WDPA hanya memuat sebagian kawasan.</li>");
  if(s==="milik")B.push("<li>Penanaman di lahan milik tidak memerlukan persetujuan perhutanan sosial. Pohon kayu yang ditanam dapat dipanen menurut aturan peredaran hasil hutan hak.</li>","<li>Pemilik hutan rakyat yang terdaftar dapat memperoleh bantuan sarana produksi atau pendampingan (Permen LHK 9/2021, Pasal 84 ayat 4).</li>");
  if(s==="hp")B.push("<li>Di hutan produksi dapat diberikan persetujuan Hutan Desa, Hutan Kemasyarakatan, Hutan Tanaman Rakyat, atau kemitraan kehutanan (Permen LHK 9/2021, Pasal 3 ayat 4).</li>","<li>HD, HKm, dan HTR berlaku 35 tahun dan dapat diperpanjang (Pasal 8 ayat 1). HKm dan HTR paling luas 15 ha per kepala keluarga (Pasal 22 ayat 7; Pasal 34 ayat 5).</li>");
  if(s==="hl")B.push("<li>Di hutan lindung dapat diberikan persetujuan Hutan Desa, Hutan Kemasyarakatan, atau kemitraan kehutanan; Hutan Tanaman Rakyat tidak termasuk (Permen LHK 9/2021, Pasal 3 ayat 3).</li>","<li>Pemanfaatan hutan lindung berupa pemanfaatan kawasan, jasa lingkungan, dan hasil hutan bukan kayu (UU 41/1999, Pasal 26). Karena itu panen kayu tidak dihitung dalam untung-rugi; pilih pohon penghasil buah, getah, atau nira.</li>");
  if(s==="hp"||s==="hl")B.push("<li>Bagi hasil kemitraan kehutanan: bila tanaman milik pemegang izin, pemegang izin paling banyak 80% dan masyarakat paling sedikit 20%; bila tanaman milik masyarakat, sebaliknya; bila belum ada tanaman, 50:50 atau sesuai kesepakatan (Pasal 51 ayat 8).</li>");
  if((s==="hp"||s==="hl")&&diJawa())B.push("<li>Di Jawa, sebagian besar kawasan hutan negara dikelola Perhutani. Penetapan KHDPK (SK.287/2022, ± 1,1 juta ha) telah dicabut lewat Kepmenhut No. 149/2025, dan SK 148/2025 menetapkan wilayah kelola Perhutani 1,38 juta ha (Permenhut 8/2026, Lampiran I; AP2SI 2026). Cek status petak ke KPH Perhutani atau Balai Perhutanan Sosial sebelum menanam.</li>");
  if(s==="hk")B.push("<li>Di kawasan konservasi, kerja sama dengan masyarakat berbentuk kemitraan konservasi (Permen LHK 9/2021, Pasal 3 ayat 2 dan Pasal 4), mengikuti zona atau blok pengelolaan. Jenis asli diutamakan dan jenis asing yang dapat menyebar dihindari.</li>","<li>Panen kayu tidak dihitung dalam untung-rugi.</li>");
  $("izinbox").innerHTML=`<ul class="lead2">${B.join("")}</ul>`;
}

/* ---------- unduh dan cetak ---------- */
function csv(){
  const T=rc.terakhir;if(!T)return;
  const N=rc.tahun,rows=[["Tahun","Pendapatan agroforestri","Biaya agroforestri","Bersih agroforestri"].concat(T.mono?["Pendapatan monokultur","Biaya monokultur","Bersih monokultur"]:[])];
  for(let t=1;t<=N;t++)rows.push([t,Math.round(T.af.B[t]),Math.round(T.af.C[t]),Math.round(T.af.B[t]-T.af.C[t])].concat(T.mono?[Math.round(T.mono.B[t]),Math.round(T.mono.C[t]),Math.round(T.mono.B[t]-T.mono.C[t])]:[]));
  rows.push([]);rows.push(["Komponen","Populasi per ha","Faktor naungan"]);
  rc.komp.forEach(k=>rows.push([(AF.tanaman(k.id)||{}).nm||k.id,popK(k),dec(faktorNaungan(k,tutupan((AF.tanaman(k.id)||{st:9}).st,k)).f,2)]));
  rows.push([]);rows.push(["Luas (ha)",rc.luas]);rows.push(["Suku bunga (%)",rc.bunga]);rows.push(["Titik",st.lok?`${st.lok.lat.toFixed(5)}, ${st.lok.lon.toFixed(5)}`:""]);
  const s="\ufeff"+rows.map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(";")).join("\r\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([s],{type:"text/csv"}));a.download="arus-kas-agroforestri.csv";document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);
}

/* ---------- alamat halaman ---------- */
function hashPart(){
  const b=[];
  if(rc.user&&rc.komp)b.push("pola="+rc.komp.map(k=>`${encodeURIComponent(k.id)}:${k.peran}${k.lama?"+":""}:${k.pop!=null?k.pop:""}`+(k.ubah&&k.ubah.harga!=null?`:h${k.ubah.harga}`:"")+(k.ubah&&k.ubah.hasil!=null?`:y${k.ubah.hasil}`:"")+(k.ubah&&k.ubah.vol!=null?`:v${k.ubah.vol}`:"")).join(","));
  if(rc.statusUser&&rc.status)b.push("status="+rc.status);
  if(rc.bunga!==14)b.push("bunga="+rc.bunga);if(rc.luas!==1)b.push("luas="+rc.luas);if(rc.tahun!==20)b.push("tahun="+rc.tahun);if(rc.tetap)b.push("tetap="+rc.tetap);
  return b.join("&");
}
function dariEx(){
  const ex=st.hashEx||{};
  if(ex.pola){rc.komp=ex.pola.split(",").map(s=>{let [id,peran,pop,...u]=s.split(":");const lama=/\+$/.test(peran||"");peran=(peran||"").replace(/\+$/,"");const k={id:decodeURIComponent(id),lama,peran:PERAN[peran]?peran:"tambah",pop:pop===""||pop==null?null:+pop,ubah:{}};u.forEach(x=>{const v=+x.slice(1);if(!isFinite(v))return;if(x[0]==="h")k.ubah.harga=v;if(x[0]==="y")k.ubah.hasil=v;if(x[0]==="v")k.ubah.vol=v;});return k;}).filter(k=>AF.tanaman(k.id)&&(R.jenis[k.id]||k.id[0]==="_"));rc.user=true;}
  if(ex.status&&STATUS[ex.status]){rc.status=ex.status;rc.statusUser=true;}
  ["bunga","luas","tahun","tetap"].forEach(k=>{if(ex[k]!=null&&isFinite(+ex[k]))rc[k]=+ex[k];});
  st.hashEx={};
}

/* ---------- siklus ---------- */
function render(Lr){
  if(!R)return;
  const kunci=st.lok?`${st.lok.lat},${st.lok.lon}`:"";
  if(kunci!==rc.kunci){rc.kunci=kunci;rc.komp=null;rc.user=false;rc.status="";rc.statusUser=false;rc.terakhir=null;}
  if(st.hashEx&&Object.keys(st.hashEx).length)dariEx();
  if(!rc.user){
    const siap=AF.E()!=null&&st.env.tGrid!=null;
    if(!siap){$("rancang").classList.add("hidden");return;}
    rc.komp=pilihAwal(Lr);
  }
  $("rancang").classList.remove("hidden");
  $("rcl").textContent=(st.arah==="hutan"
    ?"Rancangan awal mempertahankan tegakan dan menanam tanaman perkebunan yang tahan naungan di bawahnya."
    :"Rancangan awal disusun dari tanaman yang sudah ada dan tanaman dengan nilai tertinggi di atas: satu penaung, pohon serbaguna, dan pohon kayu di batas kebun.")+
    (rc.otomatis&&!rc.user&&pokokK()?` Jenis kebun belum diketahui, jadi ${AF.tanaman(pokokK().id).nm.toLowerCase()} dipakai sebagai tanaman pokok karena nilainya tertinggi; pilih jenis yang sebenarnya di bagian Yang sudah tumbuh di lahan.`:"")+
    " Ubah populasi, hasil, dan harga sesuai lapangan; semua angka di bawah langsung dihitung ulang.";
  $("rluas").value=dec(rc.luas,rc.luas%1?2:0);$("rbunga").value=dec(rc.bunga,rc.bunga%1?1:0);$("rtahun").value=rc.tahun;$("rtetap").value=fmt(rc.tetap);
  tabel();izinTampil();hitung();proyeksiTampil(Lr);
}
function ubah(){rc.user=true;AF.render();}
function mulai(){
  fetch("data/rancang.json?v=8").then(r=>{if(!r.ok)throw new Error(r.status);return r.json();}).then(j=>{R=j;
    const P=AF.SUM();if(P&&P.pustaka){Object.assign(P.pustaka,j.pustaka);}
    const ol=$("srcs");if(ol)ol.insertAdjacentHTML("beforeend",Object.values(j.pustaka).map(s=>`<li>${esc(s.t)}${s.u?` <a href="${esc(s.u)}" target="_blank" rel="noopener">Buka sumber</a>`:""}</li>`).join(""));
    if(st.lok)AF.render();}).catch(()=>{const el=$("rancang");if(el)el.insertAdjacentHTML("afterbegin",`<p class="warn">Data rancangan tidak dapat dibaca.</p>`);});
  $("rctab").addEventListener("change",e=>{
    const el=e.target.closest("input");if(!el)return;const k=rc.komp[+el.dataset.i],f=el.dataset.f,v=num(el.value.replace(/\./g,"").replace(/,/,"."));
    if(f==="pop"){k.pop=v!=null&&v>=0?Math.round(v):null;}
    else{k.ubah=k.ubah||{};if(v==null||v<0)delete k.ubah[f];else k.ubah[f]=v;}
    tabel();ubah();
  });
  $("rctab").addEventListener("click",e=>{const b=e.target.closest("button[data-del]");if(!b)return;rc.komp.splice(+b.dataset.del,1);tabel();ubah();});
  $("rcsel").addEventListener("change",e=>{const id=e.target.value;if(!id)return;const p=AF.tanaman(id);rc.komp.push({id,peran:peranBaru(p),pop:p.jenis==="kebun"&&!p.tags.includes("mpts")&&!pokokK()?null:p.jenis==="penaung"?200:p.jenis==="hutan"?50:25});tabel();ubah();});
  $("rcasum").addEventListener("change",()=>{
    const g=(id,d)=>{const v=num($(id).value.replace(/\./g,"").replace(/,/,"."));return v!=null&&v>=0?v:d;};
    rc.luas=Math.max(0.01,g("rluas",1));rc.bunga=Math.min(60,g("rbunga",14));rc.tahun=Math.max(5,Math.min(40,Math.round(g("rtahun",20))));rc.tetap=g("rtetap",0);ubah();
  });
  $("rcreset").addEventListener("click",()=>{rc.user=false;rc.komp=null;AF.render();});
  $("izinseg").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;rc.status=b.dataset.k;rc.statusUser=true;AF.render();});
  $("pbtn").addEventListener("click",ambilProyeksi);
  $("rccsv").addEventListener("click",csv);
  $("rcprint").addEventListener("click",()=>window.print());
  $("rclink").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(location.href);$("rclink").textContent="Tautan disalin";setTimeout(()=>{$("rclink").textContent="Salin tautan rancangan";},2000);}catch(e){prompt("Salin tautan ini:",location.href);}});
}
/* untuk pengujian */
AF.rancang={rc,tutupan,faktorNaungan,arus,ringkas,npv,irr,balik,karbon,pilihAwal,popK,R:()=>R};
AF.hooks.push({mulai,render,hash:hashPart});
})();
