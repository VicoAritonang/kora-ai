# Jelajah 3D — pendamping Rihla untuk Makkah dan Madinah

Fitur market `saudi` di `/explore`: peta 3D Makkah, Madinah, dan seluruh rute Hijaz, dengan Rihla sebagai pendamping yang **menggerakkan peta**: terbang ke tempat yang dibicarakan, menggambar rute sambil terbang menyusurinya, melingkari radius di atas medan dan bangunan, menandai hotel, memandu tur sinematik, dan membuka jalan kaki 3D di Uhud. Market `japan` tidak berubah.

## Arsitektur

```
web /explore (three.js, WebGL)                     api (Go)
  World ── kota, medan, landmark, label, orb  ◄──  GET  /api/v1/explore/profile   profil destinasi
  Director ── aksi berurutan, tur            ◄──  POST /api/v1/explore/resolve   klik → aksi (tanpa model)
  WalkView ── splat Uhud (WebGPU/WebGL2)     ◄──  POST /api/v1/explore/turn      pesan → NDJSON: action… say.delta… suggestions
```

- **Profil destinasi** (`internal/explore/saudi.go`): kota, 44 tempat nyata dengan koordinat (yang hanya diketahui kira-kira bertanda `Approx`, UI menampilkan "Posisi perkiraan"), area hotel, jalur kurasi (Mas'a, Quba Walk, Haramain…), 3 tur, zona jalan 3D. Hotel diambil dari sandbox (`sandbox.SaudiHotelDirectory`) sehingga sama dengan kartu hotel planner; posisinya diturunkan dari area + jarak jalan kaki.
- **Angka dari kode** (`exec.go`): jarak, menit jalan (4,5 km/jam; pelan 3 km/jam), isi radius. Rute hotel → masjid memakai jarak jalan yang tercatat di data hotel, jadi peta sejalan dengan kartu paket. Tidak ada harga di fitur ini; tombol "Hitung perjalanan ini" menyerahkan permintaan ke planner.
- **Companion** (`companion.go`): panggilan model pertama memilih aksi (tool: `show_place`, `show_route`, `show_radius`, `find_hotels`, `start_tour`, `start_walk`, `offer_planning`, …), aksi langsung dialirkan ke peta, lalu panggilan kedua berbicara. Setiap kalimat yang memuat angka berunit harus cocok dengan hasil tool (±10%), kalau tidak kalimat dibuang. Guardrail input sama dengan pipeline utama.
- **Tanpa model** (`intent.go`): bila `OPENAI_API_KEY` kosong, kuota habis, atau model lambat (>15 dtk), aturan berbahasa Indonesia/Inggris tetap menggerakkan peta. Setelah model gagal, aturan dipakai 2 menit (circuit breaker).

Konfigurasi: `MODEL_COMPANION` (bawaan `gpt-5-mini`), `MODEL_COMPANION_FALLBACK`, `MODEL_COMPANION_EFFORT` (bawaan `minimal`). Batas: 120 pesan companion per sesi per jam.

## Yang diambil dari `madinah-nabawi-uhud.zip`

| Diambil | Ukuran | Dipakai untuk |
|---|---|---|
| `uhud_splat/` (SOG ber-LOD) + `uhud_path.json` | 13 MB | Jalan kaki 3D di Uhud (`web/src/features/explore/walk/uhudWalk.ts`, diadaptasi dari `walk/splat.ts`) |
| `uhud_audio.m4a`, `nabawi_audio.m4a` | 4 MB | Suara asli saat jalan di Uhud; suara suasana Madinah |
| Teks hotspot Uhud (+ terjemahan Inggris) | — | Hotspot di mode jalan, tetap bertanda "Draf" |
| `KREDIT-DAN-LISENSI.md`, bukti lisensi PNG | — | `docs/explore/` |

**Tidak diambil**: keempat video MP4 (1,5 GB) — terlalu berat untuk web pelanggan. Hotspot yang dulu dikunci ke frame video kini diproyeksikan ulang lewat pose kamera COLMAP, sehingga tetap menempel saat menoleh di 3D (versi zip menyembunyikannya di mode 3D).

Atribusi CC BY tampil di tombol "Kredit" penjelajah dan "Yang Anda lihat" di mode jalan. Catatan di `KREDIT-DAN-LISENSI.md` tentang cara perolehan video (yt-dlp) tetap berlaku untuk turunannya.

## Menjalankan

Sama seperti README utama (api + web, `MARKET=saudi`), lalu buka http://localhost:3000/explore. Parameter URL: `?city=MED|MAK|HJZ`, `?time=dawn|day|dusk|night`, `?place=<id>`, `?hotel=<nama hotel>`, `?tour=madinah|makkah|journey`. Kartu hotel di workspace planner punya tautan "Jelajah 3D".

## Peta asli Makkah dan Madinah (WebGPU)

Kota Makkah dan Madinah kini dibangun dari data dunia nyata dan dirender dengan **WebGPURenderer** (three.js r187, shader TSL; otomatis jatuh ke WebGL2 di browser tanpa WebGPU, dengan shader yang sama).

**Sumber data** — `scripts/explore-osm.mjs` (Node murni):

| Data | Sumber | Catatan |
|---|---|---|
| Jejak & tinggi bangunan, jalan, taman, pelataran, POI | OpenStreetMap via Overpass API (ODbL) | ±3 km di sekitar masing-masing masjid utama |
| Elevasi | Terrain Tiles (Mapzen/AWS open data, PNG terrarium) | didekode di browser lewat canvas |

Google Maps tidak dipakai: ketentuannya melarang menyalin/menyimpan data peta untuk dirender ulang, dan Photorealistic 3D Tiles hanya boleh ditampilkan lewat tile Google (perlu kunci berbayar dan atribusinya). Bila nanti ingin memakainya, itu jalur terpisah (`3D Tiles` di atas scene yang sama).

```sh
node scripts/explore-osm.mjs            # proses ulang dari cache data/explore/raw
node scripts/explore-osm.mjs --refresh  # unduh ulang dari Overpass + tile elevasi
```

Keluaran: `web/public/explore/osm/{mak,med,hjz}.json` (geometri), `internal/explore/data/{mak,med}.json` (POI, di-embed ke API), `web/public/explore/terrain/` (tile elevasi).

**Bangunan** (18 tipe, masing-masing dengan pola jendela, warna, dan detail sendiri):

| Kelompok | Tipe |
|---|---|
| Rumah | `house_villa`, `house_traditional` (atap berpagar, tangki air), `house_apartment` |
| Hotel | `hotel_low`, `hotel_mid`, `hotel_tower` (mahkota emas menyala di malam hari) |
| Restoran | `rest_cafe`, `rest_fast`, `rest_family` (etalase berwarna di lantai dasar) |
| Masjid | `mosque_s`, `mosque_m`, `mosque_l` (kubah + menara prosedural), `mosque_main` |
| 1:1 dari OSM | Masjidil Haram (433 bagian ber-tinggi), Ka'bah (kiswah + sabuk emas sesuai tag warna OSM), Abraj Al-Bait (147 bagian), Masjid Nabawi (garis luar + 10 menara asli), kubah `roof:shape=dome` |
| Lain | `block`, `tower`, `minaret`, `clocktower` |

Blok yang belum dipetakan OSM **disimpulkan** di sepanjang jalan asli (terdekat ke masjid lebih dulu) dan ditandai `g: 1`; kartu info menyebutnya "bangunan perkiraan". Payung pelataran, Kubah Hijau, dan detail Masjid Nabawi dibuat oleh modul `nabawi/` (lihat bagian Masjid Nabawi).

**Shader** (TSL, `engine/materials.ts`): fasad dengan jendela per tipe yang memudar menurut jarak (tanpa kedip), jendela menyala acak di malam hari, marmer bercahaya, rumput/ubin marmer/air beriak, aspal dengan marka, lingkaran radius sebagai decal di medan dan bangunan, bloom pada senja dan malam.

**Tempat & info** (API `pois` + `hotels`):
- **Hotel**: 1.005 hotel asli (nama, nama Arab, bintang, lantai, kamar, situs bila ada di OSM). Jarak jalan ke masjid = garis lurus ke **poligon asli** masjid utama × 1,25 + 20 m, berlabel "perkiraan". Tombol "Pesan hotel ini lewat Rihla" menyerahkan nama hotel ke planner; titik integrasi untuk API hotel Anda adalah `id`/nama/koordinat hotel di `internal/explore/osm.go`.
- **Restoran/kafe**: jenis masakan dari tag OSM, atau disimpulkan dari nama ("Broast", "Mandi", "طعمية"…), dan **kisaran harga per orang yang diestimasi** dari jenis masakan dan merek (Al Baik, Kudu, Starbucks, MADO…). OSM tidak memuat harga; UI dan Rihla selalu menyebutnya estimasi.
- **Taman, atraksi, mal**: nama dan luas.

**Companion**: tool baru `find_food` (dekat tempat, masakan, kelas harga; filter dilonggarkan bertahap bila tak ada hasil), `search_place` (nama apa pun, toleran tanda baca dan kata generik), `find_hotels` (nama, bintang, dekat tempat). Katalog prompt tidak lagi memuat semua hotel; ID didapat dari hasil tool.

**Atribusi wajib** (ODbL): "© OpenStreetMap contributors" tampil permanen di pojok kanan bawah dan di layar Kredit.

## Masjid Nabawi (model detail)

Modul `web/src/features/explore/engine/nabawi/` membangun ulang Masjid Nabawi di atas data OSM. Kota generik melewati bangunan, jalan, dan area yang digantikannya.

| Berkas | Isi |
|---|---|
| `site.ts` | Tata letak dari OSM: outline perluasan Raja Fahd, gerbang (tonjolan outline), 10 menara (alas dan tinggi asli: 6 × 104 m, 4 × 70 m), bagian lama dan bagian Utsmani (dari empat menara 70 m), dua halaman dalam, blok Hujrah (dasar Kubah Hijau), kios pelataran, grid payung 25,5 m, dan 27 kubah geser |
| `geom.ts` | Builder geometri: lathe, prisma, dinding per tepi dengan uv metrik, merlon bertingkat (shurrafat), bulan sabit |
| `shading.ts` | Shader TSL procedural tanpa tekstur: fasad dua lantai (lengkung ablaq, kisi kuningan bintang delapan, nat batu, pilaster, cornice), portal gerbang (pintu emas berpanel, pita inskripsi), arkade halaman, atap marmer, pelataran (marmer putih, pita granit, inlay hitam, bintang delapan, cincin tiang), muqarnas, balustrade, lembaran timah. Relief memakai bump layar (metode Mikkelsen) dalam meter sungguhan |
| `umbrella.ts` | 250 payung (238 di pelataran dan 12 di halaman dalam): membran dihitung di GPU dari (r, θ), terbuka saat fajar dan terlipat saat senja (21,7 m) dalam gelombang dari masjid; bayangannya ikut bergerak |
| `crowd.ts` | ±3.200 jamaah di GPU: arus ke setiap gerbang dan orang berjalan di pelataran |
| `index.ts` | Perakitan: Kubah Hijau (drum oktagonal berjendela, lembaran timah hijau, finial emas), kubah timah Utsmani, 7 kubah Gerbang Raja Fahd, kubah geser yang terbuka di jam sejuk (memperlihatkan halaman dalam berkarpet), rel, dan menara (alas persegi bercerukan, oktagon, balkon bermuqarnas dengan lampu hijau, lentera, kubah berusuk, bulan sabit) |

Di seluruh kota: bayangan matahari (frustum mengikuti kamera dan di-snap per texel) dan environment map dari langit (PMREM) untuk pantulan marmer, emas, dan kubah logam.

**Yang diperkirakan:** susunan 27 kubah geser di atap, pola lantai pelataran, inskripsi gerbang (goresan bergaya khat, bukan teks), dan pola fasad. Bentuk, posisi, dan tinggi bangunan utama mengikuti OSM. Sumber fakta: Wikipedia "Prophet's Mosque" dan "Medina Haram Piazza", serta SL Rasch (proyek U-26).

**Verifikasi visual:** di mode development, `window.__world` tersedia untuk mengatur kamera (dipakai untuk screenshot headless). Hook ini tidak ada di build produksi.

## Batasan yang perlu diketahui

- Di Makkah dan Madinah, bangunan OSM dan elevasi adalah data nyata; blok yang belum dipetakan disimpulkan dari jalan. Kelengkapan OSM bervariasi (jejak bangunan Makkah masih jarang). Stasiun Haramain Makkah/Madinah, beberapa gerbang, dan miqat bertanda perkiraan.
- Nama hotel sandbox fiktif; posisinya diperkirakan dari area.
- Teks tempat dan narasi tur adalah draf editorial dan perlu ditinjau orang yang paham, seperti teks hotspot di paket zip.
- Interior Masjid Nabawi, Raudhah, dan Masjidil Haram sengaja tidak dimodelkan; tersedia tautan tur virtual resmi.
- Jalan kaki 3D butuh GPU yang layak; WebGPU dipakai bila ada, selain itu WebGL2.
