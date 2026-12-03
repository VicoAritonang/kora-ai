# Mode Ringan `/explore`: "Perjalanan" (Desember 2026)

Mode Ringan sekarang dibuka sebagai **perjalanan umrah yang bisa dirasakan sebelum dipesan**: satu film atau foto memenuhi layar, jam di pojok, beberapa kata. Reel berjalan sendiri dan hanya bertanya bila jawabannya mengubah perjalanan (di mana menginap). Rihla selalu sudah menyiapkan jawaban, dan jawaban itu dipakai bila pengguna tidak memilih. Rencana tersusun sendiri di pojok, dan di akhir Rihla menghitung harganya lewat planner.

Versi peta 2D sebelumnya tetap ada di `/explore?v=world` (juga lewat `?place=` dan `?hotel=`) untuk perbandingan. Mode Penuh (3D) tidak berubah.

## Kenapa diubah

Masukan: pengguna masih harus berpikir dan belajar (peta, pin, pintu, titik emas, busur matahari, paspor). Niyvaru adalah **jasa**, bukan software, dan target pasarnya 30+ dengan anggaran premium. Mereka ingin merasakan perjalanannya, bukan membaca peta.

Prinsipnya:

| Prinsip | Di layar |
|---|---|
| Tidak ada yang perlu dipelajari | Ketuk kanan = lanjut, kiri = kembali, tahan = jeda, geser = pindah. Keyboard: ← → spasi. Petunjuknya muncul **sekali** saja. |
| Layar penuh | Tanpa top bar situs. Saat tangan diam 3,2 detik, semua kontrol memudar sehingga hanya gambar yang tersisa. Begitu tangan bergerak, kontrol kembali. |
| Hiperaktif terhadap pengguna | Gerbang mulai sendiri dalam 12 detik. Pilihan hotel punya **Pilihan Rihla** dengan hitung mundur 10 detik. Hitung mundur berhenti selama kursor berada di atas kartu. Menyorot kartu hotel **langsung mengganti layar** dengan gambar hotel itu, dan Rihla membacakan satu kalimat tentangnya. Setiap pilihan dikonfirmasi Rihla, dan kalimat-kalimat berikutnya mengikuti pilihan itu ("4 menit dari lobi Raffles..."). Pilihan "Siapa yang ikut?" di gerbang menggeser rekomendasi. |
| Film, bukan diagram | Film 720p senyap yang autoplay di semua perangkat, dan foto dengan kamera pelan. Tidak ada peta. |
| Jujur | Setiap gambar yang bukan hotel itu sendiri diberi label **Gedungnya / Sekitarnya / Ilustrasi**. Klaim yang belum dicek tim ditandai `review`, dan halaman hotel menulis "Sebagian detail masih dikonfirmasi". |

## Alur

1. **Gerbang** (`journey/Gate.tsx`): film Ka'bah malam, salam, "Siapa yang ikut?" (opsional), lalu dua pintu (Makkah atau Madinah dulu). Menyorot pintu mengganti latar ke kota itu. Pengunjung yang kembali mendapat tombol "Lanjutkan perjalanan Anda".
2. **Reel** (`journey/Journey.tsx`): 27 momen (15 Makkah, kereta, 11 Madinah; urutan kota mengikuti pilihan), masing-masing ±8 detik, dengan garis progres per momen yang dikelompokkan per kota.
3. **Pilih hotel** (`journey/Stays.tsx › StayChoice`): tiga hotel, satu untuk setiap "rasa jarak" (**Di depan pintu** ≤4 menit, **Jalan santai**, **Lebih tenang**). Ada juga "Semua 17 hotel" dan "Lihat" (halaman hotel layar penuh).
4. **Halaman hotel** (`StaySheet`): galeri berganti sendiri, menit jalan kaki ditulis besar, janji yang bisa dicek, "Cocok untuk", lalu *Menginap di sini* dan *Tanya kamar ke Rihla*. Tombol ← → membuka hotel tetangga.
5. **Semua momen** (`Index.tsx`): dinding gambar untuk melompat ke momen mana pun.
6. **Akhir** (`End.tsx`): rencana (kota berurutan, hotel, malam ±), lalu **Hitung harga bersama Rihla** yang membuka planner dengan kalimat permintaan lengkap. Bila datang dari halaman trip, tombol pertama adalah **Kembali ke rencana**.
7. **Jalan ke masjid** (`journey/Walk.tsx`): peta kota (CityMap, palet malam) dengan rute jalan RoadNet dari lobi ke pintu masjid terdekat (atau ke tempat yang dipilih). Rute disorot emas dan digambar bertahap, titik pejalan bergerak, menit ditandai di sepanjang rute. Kolom kiri: menit, meter, langkah-langkah (lobi, tempat yang dilewati, pelataran) dan tips berjalan bersama orang tua. Kolom kanan: gambar yang terlihat (dengan label kejujuran) dan daftar tempat yang dilewati di kiri/kanan. Kontrol: putar/jeda, 1×/2×.
8. **Sekitar 1 km** (`journey/Area.tsx`): foto hotel dan radar (arah dan jarak dari hotel), lalu semua tempat dalam 1 km jalan kaki, dikelompokkan: tempat mulia, masjid, tempat makan, kafe, mal, taman. Ada chip filter; setiap kartu punya menit, meter, arah mata angin dan **Jalan ke sini** (membuka mode Jalan ke tempat itu).

Tombol *Jalan ke masjid* dan *Sekitar 1 km* ada di halaman hotel dan di layar akhir. Reel berhenti selama keduanya terbuka; Esc menutupnya.

### Tautan dari halaman trip (`/c/<id>`)

Selalu membuka mode Ringan, apa pun pilihan kualitas di perangkat:

- `?walk=<stay>[&to=<tempat>]`: mode Jalan.
- `?near=<stay>`: Sekitar 1 km.
- `?sim=1&mak=<stay>&med=<stay>&nm=<malam>&nd=<malam>&first=MAK|MED&who=<fit>`: reel dengan hotel dari rencana. Momen pilih hotel dilewati (`planned`).
- `&from=<conversation>`: tombol kembali ke rencana.

### Data sekitar (`pack/near.ts`, `pack/nearby.ts`)

`near.ts` dibuat oleh `web/scripts/build-lite-data.mjs` dari profil explore (POI OSM): 251 tempat dalam 1,2 km dari hotel, 16 landmark dengan ringkasan dan tips, 5 pintu masjid. Skrip yang sama membuat `features/trip/airports.ts` (dari `internal/reference/airports.go`) dan `features/trip/worldDots.ts` (daratan Natural Earth 1:110m, titik 1,25°). Menit jalan kaki = jarak garis lurus × 1,25 (faktor jalan) ÷ 75 m/menit, ditulis sebagai perkiraan.

## Format data: "Niyvaru pack" (`web/src/features/lite/pack/`)

Mode Ringan **tidak lagi memanggil** `GET /explore/profile` (743 KB JSON, butuh sesi dulu). Semua yang dibutuhkan layar ditulis sebagai objek dengan bentuk Niyvaru dan dibundel ke chunk Lite.

```
pack/types.ts    bentuk objek: Stay, Table, Moment, Media
pack/stays.ts    31 hotel terkurasi (17 Makkah, 14 Madinah)
pack/tables.ts   7 tempat makan dekat masjid
pack/moments.ts  27 momen perjalanan, dua arah
pack/media.ts    katalog gambar & film: ukuran besar/kecil, fokus, kredit
pack/index.ts    indeks O(1), pengisian kalimat, rekomendasi Rihla, prompt planner
pack/near.ts     (dibuat skrip) tempat, landmark, dan pintu masjid di sekitar hotel
pack/nearby.ts   pengelompokan 1 km, arah, menit jalan, tempat yang dilewati rute
```

### `Stay` (hotel menurut Niyvaru, bukan menurut supplier)

```ts
{
  id: "mak-raffles",                  // id Niyvaru, stabil lintas supplier
  city: "MAK", name, ar?, brand?,
  class: "luxury" | "upscale",        // kelas Niyvaru, bukan sekadar bintang
  stars: 5,
  band: "door" | "near" | "calm",     // jarak sebagai rasa (dihitung dari menit)
  walk: { m: 230, min: 4, side: {en,id}, listed? },   // menit sudah dihitung
  complex?: {en,id},                  // "Abraj Al Bait · Menara Jam"
  line: {en,id},                      // satu kalimat suasana
  promises: [{en,id}, ...],           // 2–3 hal yang bisa dicek tamu saat tiba
  fit: ["couple","elders","family"],  // petunjuk, bukan filter
  media: [{ id, truth: "own"|"building"|"nearby"|"illustration" }],
  geo: [lat, lon],
  ref: { osm, supplier?: { provider: "etg", id } },   // kunci booking, tidak tampil
  review?: ["all-suite & butler", ...]                // wajib dicek tim sebelum rilis
}
```

**Menambah hotel:** salin satu entri di `stays.ts`. Isi `m` (meter ke tepi masjid, dari peta atau dari hotel), `side`, `osm` dan `supplier`. Tulis `line` dan 2–3 `promises` yang bisa dibuktikan tamu. Pilih gambar dengan label `truth` yang jujur, dan isi `review` untuk klaim yang belum dikonfirmasi. `npm test` (`tests/litepack.test.ts`) akan gagal bila ada gambar yang tidak ada di disk, menit yang tidak cocok dengan meter, hotel tanpa foto nyata di urutan pertama, atau id ganda.

**Menambah foto hotel asli:** simpan `public/lite/p/<id>.webp` (1920 px) dan `<id>-sm.webp` (960 px), daftarkan di `STAY_PHOTOS` (`media.ts`) beserta kreditnya, lalu taruh di urutan pertama `media` hotel itu dengan `truth: "own"`.

### Kenapa bentuk ini lebih cepat

| | Sebelumnya (profil API) | Sekarang (pack) |
|---|---|---|
| Request sebelum layar pertama | sesi tamu + `explore/profile` | tidak ada (data ada di chunk JS) |
| Ukuran data | 743 KB JSON (kini 107 KB gzip) | UI + data Lite total **94 KB, 27,8 KB gzip** |
| Kerja saat render | mengurutkan 1.005 hotel dan 681 tempat dengan haversine di setiap ruang | lookup `Map` per id; menit, band, dan sisi sudah dihitung |
| Gambar | Commons API dipanggil dari browser saat dibuka | sudah dikurasi, ukuran tetap, di-cache 7 hari |

## Media

- **Film** (`public/lite/v/`): 10 klip 4–10 detik dari rekaman Commons CC BY 3.0, 720p H.264 senyap, 0,4–2,5 MB per klip, dengan poster WebP. Yang dimuat hanya klip di layar dan klip berikutnya. Kredit ada di `KREDIT-DAN-LISENSI.md`.
- **Foto**: 45 foto Commons yang sudah ada (`/story`) ditambah 4 foto gedung hotel (`/lite/p`). Ponsel dan mode hemat data memakai versi 960 px.
- **Madinah belum punya film.** Commons tidak menyediakannya, dan pengunduhan dari YouTube (walau berlisensi CC BY) tidak dilakukan otomatis. Sementara ini Madinah memakai foto dengan kamera pelan dan suara Nabawi.
- **Hotel belum punya foto kamar sendiri.** Kamar ditampilkan dengan foto ilustrasi berlabel. Foto resmi dari hotel atau supplier (ETG) adalah peningkatan terbesar berikutnya.

## Performa (Chrome headless, GPU dimatikan, build produksi Docker)

- 60 fps saat film diputar (frame terburuk 17 ms), heap JS ±52 MB, tanpa three.js.
- Layar pertama siap ±1 detik setelah navigasi (lokal). Tidak ada request `explore/profile`.
- Hanya 3 lapisan media yang hidup sekaligus: yang keluar, yang tampil, dan yang berikutnya (sudah dimuat di bawah). Gambar setelah berikutnya dipanaskan lebih dulu. Film dijeda saat tab disembunyikan.
- Yang bergerak hanya `transform` dan `opacity`, tanpa `backdrop-filter`.
- Header cache `/lite`, `/story`, `/media`: `max-age=7 hari, stale-while-revalidate=30 hari`.
- API: `GET /explore/profile` kini dikompresi gzip (743 KB → 107 KB) untuk mode Penuh dan versi peta.

## Catatan build Docker

Di PC ini, `docker compose up --build` gagal di langkah `next build` karena BuildKit tidak bisa menjangkau Google Fonts (ETIMEDOUT), sementara container biasa bisa. Penyebabnya jaringan build, bukan kode. Build dengan jaringan host berhasil:

```sh
docker build --network=host -f deploy/docker/web.Dockerfile -t kora-ai-web .
docker build --network=host -f deploy/docker/go.Dockerfile --target api -t kora-ai-api .
docker compose up -d --no-build api web
```

## Yang perlu dicek tim sebelum produksi

1. Semua entri `review` di `stays.ts` (suite & butler di Raffles, kategori kamar menghadap Ka'bah, status Four Seasons Madinah, foto "Hilton Hotel Makkah").
2. Meter jalan kaki masih perkiraan peta (OSM). Ganti dengan angka dari hotel atau supplier, lalu isi `walk.listed: true`.
3. Teks momen (fakta ibadah) perlu ditinjau oleh orang yang paham.
4. Foto kamar dan lobi asli per hotel.
