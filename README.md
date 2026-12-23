# Kesesuaian agroforestri

Alat penapisan awal untuk menilai tanaman perkebunan dan pohon hutan yang cocok dipadukan di suatu titik, bagian dari informasiserangga.com. Pengguna mengetik nama kecamatan atau desa, atau mengklik peta. Koordinat, ketinggian, dan kemiringan terisi otomatis dan bisa diganti manual. Halaman menebak apakah titik itu hutan atau kebun dari tutupan lahan, memeriksa apakah titik itu di kawasan lindung, lalu menyarankan tanaman perkebunan atau pohon hutan yang cocok dipadukan dengan tanaman yang sudah ada.

## Isi folder

| Berkas | Isi |
|---|---|
| `index.html` | Tampilan halaman |
| `app.js` | Pengambilan data terbuka, penilaian, peta, gambar penampang |
| `rancang.js` | Rancangan pola, naungan, untung-rugi (NPV, B/C, IRR), karbon, proyeksi iklim 2030 – 2049, hama lintas tanaman, status lahan dan jalur izin |
| `data/rancang.json` | Diameter tajuk, populasi tanaman pokok, parameter ekonomi per pohon, dan pustaka modul rancangan |
| `data/tanaman.json` | Syarat tumbuh (FAO EcoCrop), fungsi, jarak tanam, hama dan serangga bermanfaat tiap tanaman |
| `data/sumber.json` | Daftar layanan data, lisensi, batas, dan pustaka |
| `CNAME` | Nama subdomain untuk GitHub Pages |

## Memasang di GitHub Pages

1. Buat repositori baru, misalnya `agroforestri`, lalu unggah seluruh isi folder ini ke cabang `main`.
2. Di repositori: Settings > Pages > Source: Deploy from a branch, cabang `main`, folder `/ (root)`.
3. Di pengelola DNS domain (Hostinger), tambahkan catatan CNAME: nama `agroforestri`, tujuan `NAMA-AKUN-GITHUB.github.io`. Samakan dengan cara subdomain kamus dipasang.
4. Kembali ke Settings > Pages, pastikan Custom domain berisi `agroforestri.informasiserangga.com`, lalu centang Enforce HTTPS setelah sertifikat terbit.

Halaman harus dibuka lewat server web (GitHub Pages atau `python3 -m http.server`), bukan dengan membuka berkas langsung, karena data dibaca dari folder `data/`.

## Sumber data terbuka

| Data | Layanan | Lisensi | Batas |
|---|---|---|---|
| Ketinggian, rentang ketinggian, lereng | Open-Meteo Elevation API (Copernicus DEM GLO-90) | Open-Meteo CC BY 4.0, gratis non-komersial sampai 10.000 panggilan/hari | Resolusi 90 m menghaluskan lereng |
| Suhu dan curah hujan bulanan 2001 – 2025 | NASA POWER Climatology API (MERRA-2) | Gratis dan terbuka, sebutkan NASA POWER | Sel grid ± 50 km; suhu dikoreksi ke ketinggian titik 0,6 °C per 100 m |
| pH, liat, C-organik, kelas tanah | ISRIC SoilGrids REST API | CC BY 4.0, 5 panggilan/menit | Layanan beta, sedang dijeda; halaman tetap jalan tanpa data tanah |
| Tutupan lahan sekitar titik (hutan atau kebun) | ESA WorldCover 2021 10 m lewat Microsoft Planetary Computer | CC BY 4.0 | Kelas pohon juga mencakup kebun pohon, jadi pengguna tetap memilih jenis lahan |
| Kawasan lindung | WDPA (UNEP-WCMC dan IUCN), layanan ArcGIS REST | Non-komersial, kutip Protected Planet | Banyak hutan lindung dan hutan produksi Indonesia belum tercatat |
| Catatan serangga | GBIF Occurrence API | Catatan CC0 / CC BY / CC BY-NC, kutip GBIF.org | Tidak ada catatan bukan berarti tidak ada serangga |
| Syarat tumbuh dan toleransi naungan | FAO EcoCrop (salinan OpenCLIM) | Milik FAO, non-komersial dengan menyebut FAO | Tanpa API; disimpan di `data/tanaman.json` |
| Peta dan pencarian tempat | OpenStreetMap, Nominatim, Leaflet | ODbL | Nominatim 1 pencarian per detik |

Yang belum punya layanan terbuka:

- **BMKG**: API terbuka hanya prakiraan cuaca 3 hari per desa dan gempa. Data iklim stasiun di dataonline.bmkg.go.id perlu akun dan unduh manual.
- **Kawasan hutan dan penutupan lahan KLHK**: geoportal KLHK tidak dapat dihubungi secara stabil dari luar, jadi status kawasan hutan negara yang tidak tercatat di WDPA perlu dicek manual.
- **Zonasi atau blok kawasan konservasi**: belum ada sebagai data terbuka.
- **Peta tanah BBSDLP Kementan**: hanya peta tampilan, tanpa API.

## Cara menilai

1. Suhu titik = suhu rata-rata grid NASA POWER + 0,006 × (ketinggian grid − ketinggian titik).
2. Curah hujan tahunan = jumlah hujan bulanan NASA POWER. Bulan kering = bulan di bawah 60 mm.
3. Skor suhu dan skor hujan dihitung dengan rentang EcoCrop (batas bawah, optimum, batas atas). Nilai = 60% suhu + 40% hujan; suhu di luar batas membuat nilai nol.
4. Penyesuaian: ketinggian maksimum EcoCrop, anjuran ketinggian Kementan untuk tanaman yang memilikinya (kopi), dan kelas lereng.
5. Cahaya: tanaman baru yang tumbuh di bawah tajuk tanaman yang sudah ada dinilai dari toleransi naungan EcoCrop (naungan ringan atau berat: penuh; langit berawan: × 0,75; cahaya penuh: × 0,45). Pohon yang akan menaungi tanaman yang butuh cahaya penuh dikali 0,8, dan yang satu lapisan tajuk dengan tanaman yang ada dikali 0,9.
6. Bila titik berada di kawasan lindung menurut WDPA, jenis asing yang dapat menyebar tidak dianjurkan dan catatan kawasan lindung muncul.
7. Kategori: 80 ke atas sangat cocok, 60 – 79 cocok, 40 – 59 marginal, di bawah 40 tidak cocok.

Ini penapisan awal, bukan pengganti survei lapangan dan analisis tanah.

## Menambah tanaman

Data tanaman dibuat dari baris EcoCrop. Salin satu objek di `data/tanaman.json`, ganti isinya:

- `jenis`: `kebun` (tanaman perkebunan), `penaung`, atau `hutan` (pohon hutan). Tag `mpts` menandai pohon serbaguna perkebunan yang juga disarankan saat kebun dijadikan agroforestri.
- `st`: strata tajuk 1 – 5, `h`: tinggi dewasa (m), `f`: bentuk gambar (`tinggi`, `bulat`, `palem`, `pinus`, `kopi`, `perdu`, `rumpun`).
- `ec`: angka EcoCrop; `"kerabat": true` bila memakai jenis kerabat. `teduh` dan `teduhOpt`: naungan terberat yang ditoleransi (0 – 4). Bila jenis tidak ada di EcoCrop, isi `perkiraan` rentang ketinggian dan `ec: null`.
- `kons`: `asli`, `eksotik`, `invasif`, atau `hhbk`. Isi `sci` pada hama dan serangga bermanfaat agar jumlah catatan GBIF muncul.

## Rancang pola dan untung-rugi (versi 2)

Setelah titik dinilai, halaman menyusun rancangan awal: tanaman pokok (yang sudah ada, atau yang nilainya tertinggi), satu penaung yang populasinya diatur agar tutupan tajuk di atas tanaman pokok mendekati sasaran (kopi ± 40%, di dalam anjuran Kementan 30 – 50%), dua pohon serbaguna, dan satu pohon kayu di batas kebun. Semua angka bisa diubah.

1. Tutupan tajuk di atas strata s = 1 − e^(−Σ n × luas tajuk / 10.000), dengan anggapan tajuk tersebar acak dan diameter tajuk dewasa dari `data/rancang.json`.
2. Hasil per pohon turun bila naungan melebihi sasaran. Untuk kopi, hasil tidak turun sampai naungan ± 50% (Soto-Pinto dkk. 2000), lalu turun bertahap.
3. Arus kas per hektare per tahun: biaya tanam, rawat, dan panen per pohon; kayu dipanen di akhir daur lalu ditanam ulang. Kopi memakai profil biaya dan kurva hasil kebun arabika Samarang, Garut (Ciptaningtyas dkk. 2025). Dengan angka yang sama, halaman menghasilkan NPV monokultur Rp30,2 juta, dekat dengan Rp28,9 juta yang dilaporkan makalah itu (selisih 5%, karena biaya alat tahun ke-0 tidak dihitung).
4. NPV, B/C, IRR, dan tahun balik modal dihitung pada suku bunga yang dipilih (bawaan 14%, sama dengan makalah Garut). Bila tanaman pokok sudah ada, halaman menghitung selisih arus kas rancangan terhadap kebun tanpa pohon.
5. Karbon: rancangan ditempatkan di antara kopi monokultur (52 Mg C/ha) dan kopi multistrata (82 Mg C/ha) menurut tutupan tajuk dan jumlah jenis pohon (van Noordwijk dkk. 2002, Sumberjaya). Taksiran kasar, bukan pengukuran.
6. Proyeksi iklim: selisih suhu dan hujan bulanan 1995 – 2014 dan 2030 – 2049 dari tiga model CMIP6 HighResMIP lewat Open-Meteo Climate API, ditambahkan ke iklim NASA POWER titik. Dihitung hanya bila pengguna menekan tombol.
7. Status lahan: lahan milik, hutan produksi, hutan lindung, atau konservasi. Di hutan lindung dan konservasi, panen kayu tidak dihitung. Pasal yang dikutip: Permen LHK 9/2021 Pasal 3, 8, 22, 34, 51, 84; UU 41/1999 Pasal 26; catatan KHDPK dari Permenhut 8/2026 dan AP2SI 2026.

Angka ekonomi bertanda **perkiraan** belum berasal dari survei; ganti dengan hasil dan harga setempat. Alamat halaman menyimpan titik, tanaman yang ada, rancangan, harga yang diubah, dan status lahan, sehingga rancangan bisa dibagikan.

Bila Open-Meteo Elevation tidak menjawab, ketinggian dan kemiringan dibaca dari AWS Terrain Tiles (Terrarium, zoom 12).

## Pengujian

`uji/uji.js` menjalankan halaman di jsdom dengan data layanan tiruan untuk lima titik Jawa Barat (Cimenyan, Pangalengan, Ciamis, Kuningan, Cikajang) dan mereplikasi NPV kopi monokultur Garut. Jalankan dengan `npm i jsdom@24` lalu `node uji/uji.js /path/ke/folder/ini`.
