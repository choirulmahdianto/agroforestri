# Kesesuaian agroforestri

Alat penapisan awal untuk menilai tanaman perkebunan dan pohon hutan yang cocok dipadukan di suatu titik, bagian dari informasiserangga.com. Contoh lokasi: Tahura Ir. H. Djuanda (Bandung) dan Kecamatan Cikajang (Garut). Pengguna juga bisa memilih titik lain lewat peta, nama tempat, atau koordinat.

## Isi folder

| Berkas | Isi |
|---|---|
| `index.html` | Tampilan halaman |
| `app.js` | Pengambilan data terbuka, penilaian, peta, gambar penampang |
| `data/tanaman.json` | Syarat tumbuh (FAO EcoCrop), fungsi, jarak tanam, hama dan serangga bermanfaat tiap tanaman |
| `data/lokasi.json` | Lokasi contoh, fakta bersumber, dan cuplikan data cadangan |
| `data/sumber.json` | Daftar layanan data, lisensi, batas, dan pustaka |
| `data/blok-djuanda.geojson` | Opsional, belum ada. Batas blok Tahura bila dinas memilikinya |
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
| Catatan serangga | GBIF Occurrence API | Catatan CC0 / CC BY / CC BY-NC, kutip GBIF.org | Tidak ada catatan bukan berarti tidak ada serangga |
| Syarat tumbuh tanaman | FAO EcoCrop (salinan OpenCLIM) | Milik FAO, non-komersial dengan menyebut FAO | Tanpa API; disimpan di `data/tanaman.json` |
| Peta dan pencarian tempat | OpenStreetMap, Nominatim, Leaflet | ODbL | Nominatim 1 pencarian per detik |

Yang belum punya layanan terbuka:

- **BMKG**: API terbuka hanya prakiraan cuaca 3 hari per desa dan gempa. Data iklim stasiun di dataonline.bmkg.go.id perlu akun dan unduh manual.
- **Batas blok Tahura (KLHK)**: belum ada layanan terbuka yang stabil. Simpan berkas batas sebagai `data/blok-djuanda.geojson` dengan properti `blok` bernilai `perlindungan`, `pemanfaatan`, `tradisional`, atau `rehabilitasi`; halaman akan menggambarnya di peta dan memilih blok secara otomatis.
- **Peta tanah BBSDLP Kementan**: hanya peta tampilan, tanpa API.

## Cara menilai

1. Suhu titik = suhu rata-rata grid NASA POWER + 0,006 × (ketinggian grid − ketinggian titik).
2. Curah hujan tahunan = jumlah hujan bulanan NASA POWER. Bulan kering = bulan di bawah 60 mm.
3. Skor suhu dan skor hujan dihitung dengan rentang EcoCrop (batas bawah, optimum, batas atas). Nilai = 60% suhu + 40% hujan; suhu di luar batas membuat nilai nol.
4. Penyesuaian: ketinggian maksimum EcoCrop, anjuran ketinggian Kementan untuk kopi, kelas lereng, dan aturan blok kawasan konservasi.
5. Kategori: 80 ke atas sangat cocok, 60 – 79 cocok, 40 – 59 marginal, di bawah 40 tidak cocok.

Ini penapisan awal, bukan pengganti survei lapangan dan analisis tanah.

## Menambah tanaman atau lokasi

- Tanaman: salin satu objek di `data/tanaman.json`, ganti isinya. Angka `ec` diambil dari baris EcoCrop jenis itu; tulis `"kerabat": true` bila memakai jenis kerabat. Tag `kebun` muncul pada pertanyaan "tanaman perkebunan di bawah hutan", tag `hutan`, `penaung`, atau `mpts` pada "pohon hutan untuk kebun kopi". Isi `sci` pada hama dan serangga bermanfaat agar jumlah catatan GBIF muncul.
- Lokasi: salin satu objek di `data/lokasi.json`. `cuplikan` boleh dikosongkan; halaman akan mengambil data langsung.
