# Mode Ringan `/explore`: dunia 2D dan cerita berpemandu

> **Desember 2026:** mode Ringan kini dibuka sebagai "Perjalanan" (film dan foto layar penuh, data pack Niyvaru tanpa request profil). Lihat [PERJALANAN_LITE.md](PERJALANAN_LITE.md). Dunia peta 2D di bawah ini tetap tersedia di `/explore?v=world`.

## Pembaruan: suasana, bukan cerita

Masukannya: ceritanya terlalu panjang, panel pilihan terlalu kecil dan terlepas dari gambar, dan tempatnya baru sebatas masjid. Arahnya sekarang **menghadirkan suasana**:

- **Kata-kata dipangkas.** Prelude cukup tiga frasa ("Lembah Makkah." / "Magrib di Masjidil Haram." / "Senja di Madinah."), masing-masing ±4 detik. Setiap tempat hanya menampilkan nama, nama Arab, satu kalimat, dan angka yang menentukan (menit jalan, bintang, SAR). Cerita dan tips muncul hanya bila diminta.
- **Pilihan sebagai pintu di dalam gambar** (`subjects.ts › doorsFrom`, `Room.tsx › Doors`). Panel teks dan tombol kecil diganti hingga 5 pintu lengkung besar di kaki gambar, tersusun seperti serambi (sedikit melengkung dan miring, maju saat disorot). Setiap pintu memuat foto tujuannya:
  1. pemandangan berikutnya;
  2. landmark terdekat;
  3. **hotel terbaik terdekat** (bintang, lalu jarak), dengan menit ke masjid;
  4. **tempat makan** dengan kisaran SAR;
  5. **tempat singgah** (pasar, mal, museum, taman).

  Melewati sebuah pintu berarti melangkah masuk, dengan gambar bergerak maju ke arah pintu itu.
- **Jam sebagai busur matahari** di langit (tengah atas): Subuh, Siang, Senja, Malam, dengan matahari atau bulan di posisi foto yang tampil.
- **Hotel, restoran, dan tempat umum menjadi ruang** (token `s:<id>`):
  - Hotel menampilkan namanya, satu kalimat suasana menurut jaraknya ("Turun lift, dan Anda sudah di pelataran."), menit jalan ke masjid dan bintang dalam angka besar, serta tombol *Jadikan hotel saya* dan *Cek kamar lewat Rihla*.
  - Restoran menampilkan hidangan dan SAR per orang (estimasi).
  - Pasar, mal, museum, dan taman menampilkan satu kalimat sesuai jenisnya.
  - **Foto asli** (supplier, foto Commons yang menyebut namanya, atau foto di sekitar) memenuhi layar. **Ilustrasi** tidak pernah memenuhi layar: ilustrasi tampil sebagai galeri lengkung berkipas berlabel di atas **suasana kota asli pada jam itu** (Haram, Menara Jam, atau pelataran Nabawi).
- **Peta**: penanda belah ketupat untuk pasar, mal, museum, taman, dan hotel bintang lima ≤450 m dari masjid, muncul saat peta didekatkan. Hotel dan tempat makan di peta bisa langsung *Masuk*.
- **Tur suasana ±1 menit** (`tourOf`) menggantikan cerita 8 menit di sambutan dan bar. Tur berpindah otomatis setiap 6,5 detik melewati landmark, hotel dan kafe terdekat, lalu Magrib dan malam, tanpa dialog. Di akhir ada tawaran menyusun perjalanan, atau lanjut menjelajah bebas.

**Perbaikan bug:** `StillView` membuat titik fokus default `[50, 50]` baru di setiap render, yang memicu loop render (Maximum update depth) untuk foto tanpa titik fokus. Sekarang memakai konstanta.

## Pembaruan 30 November 2026 (sore): dunia 2D yang bisa dijelajahi

Versi pertama mode Ringan adalah cerita bergaya *visual novel*, dan masukannya jelas: terasa seperti percakapan, tidak ada penjelajahan, dan tidak memberi perasaan apa-apa. Mode Ringan sekarang dibuka sebagai **dunia 2D yang bisa dijelajahi bebas** (`web/src/features/world/`). Cerita berpemandu tetap ada sebagai pilihan ("Dipandu Rihla"), dan dipakai untuk tautan itinerary (`?plan=`) serta tur (`?tour=`).

**Alurnya:**

1. **Sambutan** (`Welcome.tsx`): gerbang dengan rekaman asli Ka'bah di malam hari, "السلام عليكم · Selamat datang, tamu Allah.", lalu pilihan masuk dengan atau tanpa suara. Setelah itu prelude tiga panorama yang bergeser pelan dengan satu kalimat Bodoni di masing-masing (Makkah dari ketinggian, Magrib di Haram, senja di Nabawi). Di akhir, **dua pintu** Makkah dan Madinah yang melebar saat disorot dan membuka ke kota. Pengunjung yang kembali langsung sampai di pintu.
2. **Peta kota** (`Atlas.tsx`, `cityMap.ts`): peta malam bergaya ukiran yang digambar Canvas 2D dari ekstrak OSM yang sama dengan 3D. Isinya arsiran lereng dari ubin elevasi, jalan menurut kelas, jejak bangunan asli (blok yang hanya disimpulkan nyaris tak terlihat), serta kedua masjid dalam warna marmer yang berpendar. Peta bisa digeser, dicubit, atau di-scroll. Saat dibuka, kamera terbang dari jauh ke masjid. **Pin berfoto** dengan cincin kuningan menandai tempat (pin kecil disembunyikan bila bertumpuk), dan pin berdenyut sampai tempatnya dikunjungi. **Titik emas** adalah 1.005 hotel asli (ketuk untuk melihat menit jalan kaki ke masjid, "Jadikan hotel saya", dan "Cek kamar lewat Rihla"). Lapisan tempat makan menampilkan estimasi SAR per orang. Pilihan waktu (Subuh, Siang, Senja, Malam) mengubah tinta peta.
3. **Masuk ke tempat** (`Room.tsx`, `rooms.ts`):
   - **Panorama** bisa digeser (inersia, tombol panah, berputar pelan sendiri saat dibiarkan, dengan indikator posisi), atau **foto** dengan kamera pelan yang condong mengikuti pointer.
   - **Titik emas** menjelaskan apa yang sedang dilihat. **Panah kuningan** membawa pengguna melangkah, dengan gambar bergerak maju ke arah panah lalu pemandangan berikutnya muncul.
   - Waktu lain tempat yang sama tersedia (contoh: Haram saat siang, Magrib, dan malam).
   - Panel "Di dekat sini" berisi tiga tempat terdekat. Panel tempat berisi ringkasan, "Cerita & tips" dari profil, "Menginap di dekat sini" (hotel asli terdekat yang bisa langsung dipilih), "Makan di dekat sini", ♡, dan "Tonton jalan kaki aslinya" (YouTube CC BY).
4. **Stempel & paspor** (`Journal.tsx`): tempat yang dimasuki pertama kali mendapat stempel segel kuningan (bertuliskan nama Arab) yang muncul dengan animasi. Paspor menampilkan 17 segel (yang belum dikunjungi bergaris putus-putus, dan bisa diketuk untuk pergi ke sana), lalu rencana dan tombol **Hitung bersama Rihla** (planner).
5. **Kereta Haramain**: berpindah kota memutar interlude kereta dengan jarak dan waktu dari data (453 km · 2 jam 15 menit).
6. **Suara**: suara Nabawi di Madinah, suara Uhud di Uhud, dan suara Haram (Magrib) di Makkah, berganti dengan crossfade.

**Bahasa visual: "folio perjalanan"** (`world/ornament.tsx`). Semua teknik memakai satu bahasa, perpaduan naskah iluminasi dan majalah editorial:

- **Lengkung mihrab** (`clip-path` SVG `objectBoundingBox`) dipakai sebagai pintu kota, pin peta, foto berkipas di kartu, strip pemandangan, panah langkah, dan **transisi iris**: adegan berikutnya terbuka dari lengkung kecil di titik yang diklik (`mask-size`, ±1,3 detik).
- **Girih bintang delapan** (dua persegi segel Rihla) dipakai sebagai pola latar, sudut ornamen yang menggambar sendiri (`pathLength`), dan bintang di gerbang.
- **Tipografi yang menimpa dan meluber**:
  - kata-kata Bodoni naik dari balik masker;
  - nama kota menimpa lengkung pintu dan keluar dari bingkainya;
  - angka bab bergaris luar setinggi layar di prelude;
  - nama tempat raksasa bergaris luar di balik panel ruang tempat;
  - nama Arab kota sebagai watermark paralaks di peta, dan kaligrafi vertikal di tepi;
  - kilau emas yang lewat di "tamu Allah".
- **Kedalaman dan tumpukan**: pantulan pintu di lantai marmer, foto berkipas yang menyembul dari tepi atas kartu, pratinjau pin yang mengipas saat disorot, dan kartu titik yang terbuka dengan garis penunjuk.
- **Instrumen kartografi**: kompas kiblat yang jarumnya selalu menunjuk Ka'bah dari pusat peta (derajat + jarak), skala jarak, dan pita nama tempat yang berjalan (marquee).
- **Paspor kertas**: satu-satunya permukaan terang. Stempel tinta (filter SVG) bertuliskan nama melingkar, nama Arab, dan tanggal, dengan sudut miring acak, dalam empat warna tinta.
- **Kursor kontekstual** (pointer halus saja): cincin yang mengikuti pointer dan menyebut aksinya ("Seret", "Lihat", "Masuk", "Menoleh", "Melangkah").

Semua animasi memakai transform/opacity, kecuali iris (mask) dan tinta stempel (filter statis). `prefers-reduced-motion` mematikan gerak.

**Konten:** 45 foto + **7 panorama** Commons berlisensi bebas (lihat `KREDIT-DAN-LISENSI.md`). Catatan pada titik emas sengaja singkat dan hanya memuat hal yang umum terdokumentasi. Teks panjang berasal dari profil.

**Performa** (Chrome headless, GPU dimatikan, server dev): 60 fps saat panorama berputar sendiri (frame terburuk 17 ms), heap ±52 MB, tanpa three.js. Peta digambar ulang hanya saat tangan berhenti; selama digeser, frame terakhir cukup dipindahkan lewat CSS.

**Tautan:** `/explore` → sambutan; `?place=<id>` → langsung masuk ke tempat itu; `?hotel=<nama>` → peta kotanya dengan hotel terpilih; `?city=MAK|MED`; `?plan=` / `?tour=` → cerita berpemandu, yang tombol "✕ Jelajah bebas"-nya kembali ke dunia.

**Menambah tempat atau pemandangan:** edit `VIEWS` di `world/rooms.ts`. Isinya `pano` atau `still`, lalu `hotspots` (x, y 0..1 pada gambar), `steps` (ke id pemandangan lain; dengan x, y berarti panah di dalam gambar), dan `time`. `BY_TIME` menentukan pemandangan yang dibuka pada jam tertentu. Tempat tanpa pemandangan buatan otomatis memakai fotonya di `PLACE_STILLS`. `tests/world.test.ts` memeriksa gambar, id tempat, dan setiap langkah.

---

## Cerita berpemandu (versi pertama, kini pilihan "Dipandu Rihla")


Mode **Ringan** di `/explore` tidak lagi memakai 3D. Isinya sekarang **cerita sinematik 2D** bergaya *visual novel*: foto dan rekaman asli Makkah dan Madinah mengisi layar dengan kamera pelan, Rihla bercerita baris demi baris, pilihan pengguna mengisi **rencana perjalanan** di samping, dan adegan terakhir menyerahkan rencana itu ke planner untuk dihitung harganya.

Mode **Penuh** tetap peta 3D yang sama (`JELAJAH_3D.md`), tidak diubah.

## Kenapa pendekatannya diganti

Mode Ringan 3D tetap berat di laptop biasa, dan setiap pemangkasan (piringan kota, bangunan kotak, tanpa cahaya) membuatnya terlihat makin tidak nyata. Masalahnya ada di pendekatannya. Kesan "nyata" tidak harus datang dari geometri. Gambar dan suara yang memang direkam di sana, ditambah alur cerita yang membuat orang membayangkan dirinya berada di tempat itu, bisa memberi kesan yang sama dengan beban yang jauh lebih kecil.

## Riset singkat: pengalaman 2D yang terasa nyata

| Rujukan | Yang diambil |
|---|---|
| **Visual novel / galge** (ink dari inkle, Ren'Py, Pixi'VN) | Kotak dialog dengan nama pembicara, teks muncul bertahap, klik/spasi untuk lanjut, pilihan bernomor (tombol 1–4), dan tombol kembali. Pola ini sudah familier dan bisa dimainkan dengan satu jari. |
| **Florence** (Mountains), interactive novella | Pilihan kecil yang terasa personal ("siapa yang ikut?", "hari-hari seperti apa?"), bukan formulir. |
| **Scrollytelling jurnalistik** (Snow Fall NYT, pemenang Shorthand/Webby 2025–26) | Foto penuh layar, judul Bodoni besar, fakta berangka di samping narasi, dan kredit di setiap gambar. Sumber nyata membuat pembaca percaya. |
| **Efek Ken Burns & paralaks 2.5D** (Codrops, Parallax Engine, PortalInk UIST'24) | Kamera pelan ke titik fokus foto, ditambah lapisan yang bergeser sedikit mengikuti pointer atau kemiringan ponsel. Efek kedalamannya cukup tanpa model 3D. |
| **Video interaktif perjalanan** (Visit Denmark × Expedia, Brand USA) | Video pendek di dalam alur, bukan di halaman terpisah, dengan ajakan langsung di titik paling emosional. Angka konversi dari vendor tidak diaudit, jadi tidak dijadikan janji. |
| **Rasa tempat dalam game** (riset *sense of place*) | Rasa tempat muncul dari navigasi + narasi + pengulangan. Karena itu ada peta mini yang menandai posisi setiap adegan, dan setiap tempat punya cerita, tips, serta angka jaraknya sendiri. |

Kesimpulannya: gunakan **foto/rekaman asli + narasi orang kedua + pilihan yang langsung terlihat akibatnya + angka yang benar**, semuanya dalam CSS/HTML biasa.

## Pengalaman pengguna

1. **Kartu pembuka**: judul, "Mulai dengan suara / tanpa suara" (sekaligus izin autoplay audio).
2. **Prolog** (±8 menit, 23 adegan): pembuka → pilih *Makkah dulu* atau *Madinah dulu* → kota pertama → kereta Haramain → kota kedua → siapa yang ikut, berapa malam, ritme → rencana dibacakan dalam satu kalimat.
3. **Pilihan yang menulis rencana**: urutan kota, hotel per kota (3 pita jarak dari **hotel asli** di data: < 300 m, 300–800 m, > 800 m, lengkap dengan contoh hotel, bintang, dan menit jalan kaki), siapa, lama, ritme, serta tombol ♡ "Ingin ke sini" di setiap tempat.
4. **Panel "Rencana Anda"** (kanvas): peta mini SVG (tempat, jalur kurasi, rute yang ditanyakan), isian rencana yang terisi saat dipilih, daftar hari untuk itinerary, dan tombol **Susun paket**.
5. **Kartu akhir**: kalimat rencana (prompt planner) yang bisa dilengkapi (berangkat dari, kapan, siapa, lama) → **Hitung bersama Rihla** membuka percakapan planner (`useLaunchKora`). Ada juga salin tautan cerita (`?draft=` menyimpan pilihan), kembali ke rencana, dan ulangi.
6. **Tanya Rihla** di kotak dialog: "hotel dekat Nabawi", "jarak ke Quba dari Nabawi", "makan dekat Haram", "apa saja dalam 1 km". Jawaban berupa adegan sisipan (tempat itu, lalu kembali ke cerita) atau kartu (rute dengan km/menit, daftar hotel/tempat makan yang bisa dibuka).

### Tautan yang sama untuk kedua mode

| Tautan | Penuh (3D) | Ringan (cerita) |
|---|---|---|
| `/explore` | peta kota | prolog |
| `/explore?plan=…&day=…` (journey & canvas planner) | hari di peta 3D | cerita per hari: kereta bila pindah kota, pembuka hari, satu adegan per tempat, aktivitas tanpa tempat di "Juga hari ini" |
| `/explore?tour=madinah\|makkah\|journey` | tur sinematik 3D | tur yang sama sebagai adegan |
| `/explore?place=<id>` / `?hotel=<nama>` | terbang ke tempat | adegan tempat (cerita, tips, jarak) lalu pilihan hotel / adegan hotel dengan ajakan pesan |

Tombol **Ringan | Penuh** ada di kedua mode. "Penuh" dari cerita membuka peta 3D tepat di tempat yang sedang diceritakan.

## Arsitektur

```
app/explore/page.tsx
  └─ features/explore/ExploreGate.tsx     memilih mode (quality.ts: chip grafis / pilihan tersimpan)
       ├─ full → features/explore/Explorer.tsx (3D, tidak berubah)
       └─ lite → features/story/Story.tsx      (tidak pernah memuat three.js)

features/story/
  types.ts    Scene, Shot, Line, Choice, Draft (rencana)
  media.ts    45 foto (kredit), 6 rekaman (Commons/YouTube), suara latar, tempat → foto
  script.ts   prolog bilingual (EN/ID) dan lompatan "@leave-MAK" dll.
  build.ts    cerita dari prolog / itinerary / tur / satu tempat / hotel; angka dari profil
  draft.ts    rencana: patch, prompt planner, simpan di tautan
  intent.ts   "Tanya Rihla" berbasis aturan → satu ExploreCommand
  store.ts    zustand: adegan, baris, rencana, suara, detour
  Screen.tsx  foto/rekaman, Ken Burns, condong (paralaks), cahaya waktu, atmosfer
  Ledger.tsx  peta mini + panel rencana
```

**Data:** semua dari `GET /api/v1/explore/profile` yang sama dengan 3D (44 tempat dengan ringkasan, cerita, dan tips; 1.005 hotel OSM dengan jarak jalan; 11 jalur kurasi dengan jarak/menit; 3 tur). Tanya Rihla memakai `POST /explore/resolve` (kode, **tanpa model**). Tidak ada perubahan di API Go.

**Angka:** jarak dan menit jalur kurasi dari data (`distance_m`, `minutes`), atau panjang polyline + 4,5 km/jam seperti API (ditandai "≈"). Jarak tempat ke masjid adalah garis lurus (berlabel "Garis lurus"). Jarak hotel adalah `walk_m` dari data, dan bila diperkirakan diberi label "perkiraan". Tidak ada harga di mode ini; harga hanya muncul dari planner.

## Performa (laptop biasa)

- **Tanpa WebGL.** Yang bergerak hanya `transform` dan `opacity` (dikerjakan compositor, tanpa repaint). Panel di atas gambar yang bergerak memakai latar solid, bukan `backdrop-filter`, dan tidak ada `mix-blend-mode`.
- Hanya 2 gambar yang ada di halaman (yang tampil dan yang sedang memudar). Foto pertama adegan berikutnya diunduh lebih dulu dengan prioritas rendah. Ponsel dan mode hemat data memakai versi 960 px (±50 KB). Layar lebar memakai 1920 px (±180–300 KB).
- Video baru dimuat saat adegannya tampil (480p WebM, cadangan 360p H.264), dijeda saat tab disembunyikan, dan posternya tetap tampil bila video gagal. YouTube baru dimuat saat tombolnya diklik.
- `prefers-reduced-motion` mematikan kamera, atmosfer, dan efek ketik.
- Hasil ukur (Chrome headless, **GPU dimatikan**, render perangkat lunak, server dev): 60 fps di adegan dengan Ken Burns + partikel, heap JS ±50 MB, 0 berkas three.js termuat.

## Menambah atau mengubah cerita

- **Adegan prolog**: edit `script.ts`. Setiap adegan punya `shots` (foto dari `STILLS` atau `footage`), `lines` (EN/ID; `shot: n` berganti gambar), `place` (id profil: peta mini dan fakta), `tell` (teks profil yang dibacakan: `summary`/`story`/`tip`), `path`, `choices`/`hotels`, `atmosphere`, `ambience`. `tests/story.test.ts` memeriksa bahwa semua id adegan, foto, dan tempat benar, dan kedua urutan kota berakhir di kartu akhir.
- **Foto baru**: tambahkan WebP 1920 px dan `-sm` 960 px di `web/public/story/`, masukkan kreditnya ke `STILLS`, lalu petakan ke tempat di `PLACE_STILLS`. Tes gagal bila berkas atau kreditnya tidak ada.
- **Teks antarmuka**: `t.story` di `i18n/index.tsx` (ID dan EN).

## Titik integrasi LLM (nanti)

Saat ini, "Tanya Rihla" di mode cerita sengaja **tidak memanggil model** (OpenAI dikerjakan terpisah). Integrasinya cukup di satu tempat:

- `features/story/intent.ts › readAsk(text, profile, here)` mengembalikan `ExploreCommand`. Model bisa menggantikannya dengan mengembalikan perintah yang sama, atau langsung memakai `exploreTurn` (NDJSON: `action`, `say.delta`, `suggestions`). `AskBar` di `Story.tsx` sudah menangani aksi `fly` (adegan sisipan), `route`/`hotels`/`pois`/`radius` (kartu), `walk`, dan `tour`.
- Narasi adegan yang dibuat model (misalnya hari yang belum punya teks) bisa masuk sebagai `Line` biasa. Aturannya sama dengan companion 3D: angka harus berasal dari hasil tool.

## Batasan

- Foto Commons adalah foto **tempat** itu, tetapi bukan dari tanggal atau musim perjalanan pengguna. Foto hotel dari supplier hanya dipakai bila mode supplier `live`. Bila tidak ada, ilustrasi kamar diberi label "Ilustrasi".
- Commons tidak punya video Masjid Nabawi berlisensi bebas, jadi Madinah memakai foto, suara asli, dan YouTube CC BY (lihat `KREDIT-DAN-LISENSI.md`).
- Video Ka'bah dan suara latar Makkah diputar langsung dari server Commons. Bila offline, poster dan foto tetap tampil.
- Narasi prolog adalah draf editorial (seperti teks tempat dan tur) dan perlu ditinjau orang yang memahami fikih dan adab ziarah.
- Kode Ringan 3D lama (`engine/cityLite.ts`, `focus.ts`, preset `lite` di `quality.ts`) tidak lagi bisa dibuka dari UI. Kode itu dibiarkan agar perubahannya kecil, dan bisa dihapus bila mode Penuh sudah final.
