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

Data Google Maps tidak dipakai untuk membangun scene: ketentuannya melarang menyalin/menyimpan data peta untuk dirender ulang, dan Photorealistic 3D Tiles hanya boleh ditampilkan lewat tile Google (perlu kunci berbayar dan atribusinya). Bila nanti ingin memakainya, itu jalur terpisah (`3D Tiles` di atas scene yang sama). Google hanya dipakai sebagai **bukti foto** lewat Street View (lihat "Jalan asli" di bawah).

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

## Jalan, medan, dan kamera (optimasi November 2026)

**Medan dua tingkat** (`engine/terrain.ts`): mesh kasar 256×256 sampai cakrawala, ditambah persegi halus di atas kota (`CORE` di `World.ts`: Makkah ±3,4 km dengan sel 16 m; Madinah ±4,5 km dengan sel 18 m). Persegi halus disejajarkan ke garis grid kasar. Sel kasar di bawahnya diturunkan 60 m, dan tepinya diberi *skirt* 40 m agar tidak ada celah. Tile elevasi (±35 m/piksel) diperhalus dua kali dengan blur 3×3 supaya tidak tampak berfaset.

**Jalan dipahat ke medan** (`Terrain.grade`, `city.gradeRoads`): profil memanjang setiap jalan diratakan (jendela ±45 m untuk jalan kecil, ±90 m untuk jalan utama). Koridor selebar jalan + 2,5 m, ditambah bahu 10–16 m, di-*blend* ke profil itu (cut & fill), dan di persimpangan nilainya dirata-ratakan. Terowongan dan jembatan tidak memahat.

**Ribbon jalan** (`ribbonInto`): miter di tikungan (lebar tetap), ujung bulat di setiap ujung (sambungan antar-way OSM tanpa takik), dan tepi yang selalu ≥ medan + 0,2 m di lereng. Shader jalan (`towardCamera` di `materials.ts`) menggeser vertex ke arah kamera sepanjang sinar pandangnya sendiri. Posisinya di layar tidak berubah, tetapi jalan selalu menang depth test melawan tanah (tidak berkedip, termasuk di kejauhan). Urutan lapisnya: jalan utama di atas jalan lingkungan, jalan lingkungan di atas trotoar, dan trotoar di atas taman/plaza. Marka memudar setelah ±1 km. Poligon taman/plaza dipecah sampai sisi ≤24 m agar mengikuti bukit.

**Kamera dibatasi ke kota**: titik pandang dijepit ke kotak tempat-tempat kota + persegi OSM + 1,5 km (`cityBounds`). Jarak maksimum 9 km (sebelumnya 2,6 × extent, ±45 km di Makkah). Kabut dan far plane mengikuti jarak (`far ≈ 1,08 × (1,25·d + 7,5 km)`, sebelumnya ≥87 km), sehingga lebih ringan dan depth buffer jauh lebih presisi. Peta "Perjalanan" (Hijaz) tidak berubah.

**Loading tidak lagi membeku**: dua persegi segel Rihla kini lapisan HTML (bukan `<g>` SVG), sehingga putarannya berjalan di compositor walau main thread sibuk. `setCity` membangun per tahap (`data → terrain → buildings → streets → places → shaders`) dengan jeda satu frame di antaranya; tirai menampilkan tahapnya, dan semua shader dikompilasi (`compileAsync`) sebelum tirai diangkat.

## Dua kualitas grafis: Penuh dan Ringan

> **Pembaruan 30 November 2026:** mode **Ringan** sekarang adalah **cerita sinematik 2D** (foto dan rekaman asli, tanpa WebGL). Lihat `CERITA_2D.md`. Peta 3D hanya dipakai di mode **Penuh**. Uraian Ringan 3D di bawah ini adalah catatan historis. Kodenya masih ada, tetapi tidak lagi bisa dibuka dari UI.

Switch **Ringan | Penuh** ada di HUD. Pilihan pengguna disimpan di `localStorage` (`niyvaru.explore.quality`). Kunjungan pertama memilih berdasarkan nama chip grafis (`WEBGL_debug_renderer_info`): kartu diskrit (NVIDIA, Radeon RX/Pro, Intel Arc) mendapat Penuh, sedangkan grafis terintegrasi, Apple, perangkat sentuh, dan chip yang tidak dikenal mendapat Ringan. Mengganti kualitas membangun ulang renderer, lalu membuka kembali kota dan waktu yang sedang dilihat. Preset ada di `engine/quality.ts`.

| | Penuh (seperti sebelumnya) | Ringan ("semi-3D", `engine/cityLite.ts`) |
|---|---|---|
| Frame | setiap frame layar | 30 fps saat bergerak, 10 fps saat diam; resolusi adaptif (turun bertahap hingga 60 % bila frame melambat, naik lagi bila longgar) |
| Pixel ratio / MSAA | ≤1,5 / ya | ≤1 / tidak |
| Pencahayaan | PBR (MeshStandard) + noise prosedural per piksel | **unlit**: cahaya "peta" tetap dipanggang ke warna vertex (dinding menurut arah, kaki dinding lebih gelap, hillshade medan); waktu menjadi satu `tint` (hangat saat subuh/senja, biru gelap saat malam); tanpa noise, tanpa tone mapping |
| Rumah & blok kecil | jejak asli + jendela prosedural | **kotak** pada persegi panjang terkecil yang memuatnya (10 segitiga per rumah), satu warna |
| Gedung lain | jejak asli | jejak disederhanakan (Douglas–Peucker 1,5 m); garis jendela murah di gedung ≥25 m, menyala saat malam; kedua masjid utama tetap dengan halamannya |
| Tangki air / kubah / menara | ya / 20×10 / 10 sisi | tidak ada / 10×5 / 6 sisi (Lambert) |
| Masjid Nabawi | model detail (payung, shader relief, kubah geser) | **model detail yang sama** (tanpa jamaah, tanpa bayangan); di Makkah Masjidil Haram, Ka'bah, Menara Jam, dan menara-menaranya memakai renderer Penuh |
| Jalan | sampel 8 m, ujung bulat 6 segmen, termasuk trotoar & tangga | sampel 18 m, ujung 3 segmen, tanpa trotoar & tangga, warna datar |
| Pemotongan | satu mesh untuk seluruh kota | petak 1 km (bangunan & jalan): yang di luar layar atau di balik kabut tidak digambar |
| Bayangan, bloom, refleksi (PMREM), jamaah Nabawi | ya | tidak |
| Cakupan kota | seluruh ekstrak OSM (±3 km dari masjid) | **satu piringan** (`engine/focus.ts`): radius 1,4 km dari Masjid Nabawi / 1,5 km dari Masjidil Haram (±50 % radius Penuh). Hanya bangunan yang seluruhnya di dalam piringan yang digambar, jalan dan rel dipotong di tepinya. Yang di luar (Quba, Uhud, hotel jauh) tidak punya model, pin, atau label: tetap bisa dipilih dari chat, tur, dan daftar, kartunya memberi tahu "di luar peta 3D Ringan · X km" dengan tombol **Lihat di mode Penuh**; kamera berhenti di tepi menghadap ke arahnya dan tepi piringan menampilkan nama + jaraknya; rute dipotong di tepi (kartu tetap memakai jarak & waktu penuh dari API) |
| Medan | 256 segmen sampai cakrawala + sel kota 16–18 m | **piringan saja** (`Terrain.disc`): sel 16–18 m seperti Penuh, dipotong bulat, dengan bibir emas dan dinding tanah di tepinya; tidak ada medan di luarnya (±6–7 km² vs 625–1.225 km² sebelumnya) |
| Label | hingga 48 | hingga 16 |
| Kabut / zoom-out maks. | +7,5 km / 9 km | +3,5 km / 6 km |

Segitiga yang benar-benar digambar (lolos frustum) di Madinah: dari dekat (500 m) Penuh **2,14 jt** vs Ringan **454 rb** (−79 %); ikhtisar kota (2,6 km) **2,14 jt** vs **556 rb** (−74 %). Saat kamera diam: Penuh 60 fps, Ringan 10 fps. (Angka segitiga ini diukur sebelum piringan. Dengan piringan, Ringan di Madinah menggambar 2.758 dari 21.429 bangunan (12,9 %) dan 9 % panjang jalan, dengan medan ±40 rb segitiga; di Makkah 3.593 dari 18.825 (19,1 %, termasuk 599 bagian Haram/Ka'bah/Menara Jam dengan renderer Penuh), 20 % jalan, dan medan ±58 rb segitiga.) dan 37 % titik jalan, di Makkah 4.395 dari 18.825 (23 %) dan 60 %; medan halus ±50 % lebih sedikit segitiganya.) Indeks bangunan tidak berubah (yang tidak digambar hanya dilewati), jadi klik bangunan, POI, dan rute tetap sama; `tests/focus.test.ts` menguji aturannya pada data asli. Kota, jalan, label, rute, radius, spotlight, mode per hari, dan companion sama di kedua mode, termasuk klik bangunan (picking per petak). Mode "aktif" dipicu oleh gerak kamera (termasuk damping), pointer/wheel, penerbangan kamera, animasi radius, orb yang sedang terbang atau berpikir, dan transisi waktu.

## Spotlight tempat (hotel, tempat makan, landmark, tempat umum)

Mengklik hotel, restoran/kafe, landmark, atau taman/mal/atraksi membuka **spotlight** bergaya undangan (`Spotlight.tsx`). Kolom kiri berisi cerita; kolom kanan berisi galeri; peta 3D tetap terlihat di tengah. Di layar kecil, spotlight menjadi sheet dari bawah (foto dulu). "Detail lengkap" kembali ke kartu detail lama (rate ETG, kebijakan); dari kartu itu, tombol "✦ Sorotan" membuka spotlight lagi. Bangunan tanpa nama hanya punya kartu detail. Spotlight tidak muncul saat tur, mode per hari, jalan 3D, atau panel Street View aktif. Esc menutupnya.

**Kiri (isi diambil dari data, tidak dikarang):** jenis, area, dan kota; nama besar (Bodoni) dan nama Arab; kalimat pemikat; tiga angka utama; ajakan; sorotan; kutipan; catatan kecil.

| | Kalimat pemikat | Angka | Ajakan utama |
|---|---|---|---|
| Hotel | "N menit berjalan kaki ke {masjid}" (`ceil(walk_m/75)`, sama dengan API) | bintang, jarak ke masjid, kamar/lantai | Pesan lewat Rihla |
| Tempat makan | jenis makanan dari data | SAR per orang (estimasi), ke tepi masjid, kelas harga | Seberapa jauh dari masjid? |
| Landmark | ringkasan profil | jarak garis lurus ke masjid, tinggi | Jelajahi 3D / buka kota / rute; jika tidak ada: **Rencanakan perjalanan ini** (diserahkan ke Rihla) |
| Taman, mal, atraksi | kalimat per jenis | luas, ke tepi masjid | Seberapa jauh dari masjid? |

Ajakan sekunder: dalam 1 km, makan atau hotel di dekatnya, jalan asli (Street View), situs resmi. Ajakan yang menggerakkan peta menutup spotlight supaya kartu aksinya terlihat. Ringkasan supplier dari mode mock tidak ditampilkan.

**Kanan: galeri.** Foto besar dengan Ken Burns pelan, berganti tiap 6,5 detik (berhenti saat disorot pointer), ditambah strip thumbnail. Setiap foto berlabel sumbernya (`promo.ts`):

| Jenis | Urutan sumber |
|---|---|
| Hotel | foto supplier (ETG live) → foto Commons yang judulnya memuat semua kata khas nama hotel → kamar/lobi kurasi (**"Ilustrasi — bukan foto tempat ini"**), minimal 4 foto |
| Tempat makan | foto Commons yang menyebut namanya → **ilustrasi hidangan** dari 23 foto kurasi, dikelompokkan menurut jenis makanan (Arab/Turki, ayam & burger, Asia/biryani, kopi). Hidangan yang disebut di deskripsinya tampil lebih dulu (Albaik → ayam goreng). Label menyebut nama hidangannya. |
| Landmark, tempat umum | foto Commons yang menyebut namanya ("Foto asli") → foto lain dalam radius 450 m (700 m untuk kedua masjid utama) berlabel **"Di sekitar tempat ini"**, maksimal 2 per fotografer → render 3D Niyvaru bila Commons punya kurang dari 3 foto |

Panorama 360° (rasio ≥1,9:1) tidak dipakai karena terlihat melengkung. Pencocokan nama memecah tanda hubung dan mengabaikan kata umum (hotel, masjid, jabal, restaurant, …). Tempat makan dan hotel hanya menanyai Commons bila namanya mengandung kata khas (≥4 huruf). Commons mengirim info gambar (dengan metadata lisensi) hanya untuk sebagian halaman per jawaban (`continue.iicontinue`); `commonsPhotos` mengikuti kelanjutannya hingga 4 kali lalu menggabungkannya. Tanpa itu hasilnya acak, kadang kosong. Hasil Commons dibagi antara spotlight dan kartu detail (cache 1 jam). Test: `web/tests/promo.test.ts`.

## Rute di jalan, radius di tanah

- **Rute mengikuti jalan asli** (`engine/roadnet.ts`): graf dari jalan OSM (way berbagi node di persimpangan) dengan A*. Jalan kaki menghindari motorway dan lebih memilih trotoar; mobil menghindari trotoar/tangga dan lebih memilih jalan utama. Kedua ujung di-*snap* ke node terdekat (≤350 m) yang berada di komponen jaringan yang sama. Kalau gagal, garis lurus tetap dipakai. Jalur kurasi (Mas'a, Quba Walk, …) tetap memakai titik kurasinya. **Angka di kartu tetap dari API.** Rute di peta hanya gambar.
- **Gaya peta**: titik-titik amber untuk jalan kaki, garis putus-putus hijau untuk mobil, putih untuk kereta, masing-masing dengan garis tepi gelap. Lebarnya konstan di layar (dihitung di shader), ada animasi alir, dan salinan tipis menampilkan bagian yang tertutup gedung.
- **Radius diproyeksikan ke tanah** (`decal`): cincin tegas, isian berwarna dengan cincin seperempat dan sapuan pelan, serta daratan di luar lingkaran digelapkan. Efek ini diterapkan penuh pada jalan, atap, dan tanah, tetapi hanya sedikit pada dinding. Label "1 km" menempel di cincin, di sisi yang terdekat ke kamera.

## Jalan asli (Street View)

Tombol **"Jalan asli"** di HUD mengaktifkan mode pilih: klik di mana saja di peta, dan panel menampilkan titik itu menghadap arah kamera 3D. Setiap kartu info juga punya tombol **"Lihat jalan aslinya"**. Ada dua mode:

- **Foto asli di sekitar sini** (selalu tampil, tanpa kunci): galeri foto bergeotag dari **Wikimedia Commons** (`features/explore/commons.ts`). Galeri diambil lewat satu request langsung dari browser (`generator=geosearch`, radius 1 km, `origin=*`) dan hanya menyimpan foto JPEG/WebP ≥800×500. Gambar berjudul peta/logo/denah/diagram disaring. Hasilnya diurutkan dari yang terdekat, maksimal 12. Setiap foto menampilkan penulis, lisensi, dan jaraknya dari titik, lalu tertaut ke halaman Commons-nya; ini memenuhi atribusi CC. Cakupannya padat di sekitar kedua masjid (500+ foto dalam 1 km). Di jalan-jalan Madinah ada juga foto jalanan Mapillary yang sudah diimpor ke Commons. Koordinat titik yang diklik dikirim browser ke API Wikimedia.
- **Tautan Google** (tanpa kunci): kompas arah kamera, Street View (`map_action=pano`), dan Google Maps. Maps URLs tidak memerlukan kunci atau akun.
- **Dengan `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY`** (opsional): panorama Street View tampil di dalam panel di atas galeri. Maps Embed API memang tanpa biaya pemakaian, tetapi kuncinya hanya bisa dibuat di proyek GCP dengan *billing account* (kartu kredit). Batasi kunci ke origin web Anda. Variabel ini sudah diteruskan di `web.Dockerfile` dan kedua compose.

Tidak ada citra atau data Google yang disalin ke scene. Cakupan Street View berbeda per jalan; bila titik itu tidak tercakup, Google menampilkan panorama terdekat. Test: `web/tests/commons.test.ts`.

## Perjalanan per hari dalam 3D

Setiap journey Makkah/Madinah (halaman cerita: tombol di hero dan di setiap bab) dan setiap itinerary di canvas planner (tombol di atas daftar dan per hari) bisa dibuka di `/explore?plan=…&day=…`. Rencana dikodekan base64url di URL sehingga bisa dibagikan.

- `features/explore/dayplan.ts` mencocokkan nama aktivitas katalog (EN, plus ejaan ID umum) ke landmark: Umrah → Haram, Ka'bah, Safa → Marwah dengan jalur Mas'a; Quba Walk → jalur kurasi; dan seterusnya. Yang tidak ada di landmark dicocokkan ke **tempat asli OSM** berdasarkan kata nama yang khas (mis. "As-Salaam Museum", "Dates Market Madinah", "Masjid al Jinn"). Yang tetap tidak cocok **ditampilkan sebagai "Belum ada di peta 3D"**, tidak ditebak.
- Kota setiap hari ditentukan dari mayoritas tempatnya, lalu area/teks, lalu hari sebelumnya. Jika kota berpindah Makkah↔Madinah, hari itu dimulai di peta Hijaz dengan jalur kereta Haramain.
- Saat diputar: waktu (subuh/siang/senja/malam) mengikuti bab, tempat-tempat diberi nomor di peta dan disambung jalur jalan (jalan kaki ≤2,5 km, selebihnya mobil), lalu Rihla terbang dari satu titik ke titik berikutnya sambil membacakan aktivitas dan ringkasan tempat. Panel kanan berisi chip hari, daftar titik (klik untuk terbang ke titik itu), daftar aktivitas yang tidak ada di peta, serta tombol putar/jeda dan hari sebelumnya/berikutnya.
- Test: `web/tests/dayplan.test.ts` memastikan setiap hari pada journey Makkah/Madinah punya minimal satu titik di peta, memakai data OSM yang sebenarnya.

## Batasan yang perlu diketahui

- Di Makkah dan Madinah, bangunan OSM dan elevasi adalah data nyata; blok yang belum dipetakan disimpulkan dari jalan. Kelengkapan OSM bervariasi (jejak bangunan Makkah masih jarang). Stasiun Haramain Makkah/Madinah, beberapa gerbang, dan miqat bertanda perkiraan.
- Nama hotel sandbox fiktif; posisinya diperkirakan dari area.
- Teks tempat dan narasi tur adalah draf editorial dan perlu ditinjau orang yang paham, seperti teks hotspot di paket zip.
- Interior Masjid Nabawi, Raudhah, dan Masjidil Haram sengaja tidak dimodelkan; tersedia tautan tur virtual resmi.
- Jalan kaki 3D butuh GPU yang layak; WebGPU dipakai bila ada, selain itu WebGL2.
