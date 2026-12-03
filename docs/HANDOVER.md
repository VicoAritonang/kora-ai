# Serah terima — Kora AI (market Saudi: Rihla + Jelajah 3D)

Status per **3 Desember 2026** (§0 adalah pembaruan terbaru; §1–§9 dari 24 November 2026 masih berlaku kecuali disebut lain). Dokumen ini untuk tim yang melanjutkan proyek. Targetnya ±60% dari standar serah terima tim IT kami: cukup untuk menjalankan, memahami, dan melanjutkan tanpa pemilik lama. Bagian "Yang belum ada" mendaftar 40% sisanya.

Branch: `staging/saudi-explorer` (berbasis `main` @ `46e859b`), di-push ke `origin` (`github.com/VicoAritonang/kora-ai`).

---

## 0. Pembaruan 3 Desember 2026 — melanjutkan di laptop lain

### 0.1 Menyiapkan laptop baru

```sh
git clone https://github.com/VicoAritonang/kora-ai.git && cd kora-ai
git checkout staging/saudi-explorer
# .env TIDAK ada di repo: salin dari laptop lama lewat jalur aman (bukan chat/email)
docker compose up -d --build redis api worker        # api :8080
cd web && npm install && npm run dev                  # web :3000
```

Yang **tidak** ikut di repo (sengaja, lihat `.gitignore`) dan perlu dipindahkan manual bila dibutuhkan:

| Item | Ukuran | Perlu untuk |
|---|---|---|
| `.env` (`OPENAI_API_KEY`, `OPENROUTER_API_KEY`, `NEON_DB_URL`, dst.; daftar lengkap di `.env.example`) | kecil | Wajib untuk api/worker |
| `.media-src/` | ±250 MB | Hanya untuk membangun ulang media Lite (`web/scripts/build-lite-data.mjs`). Hasil build-nya (`web/public/lite`, `media`, `story`) sudah ada di repo |
| `madinah-nabawi-uhud.zip` | 1,5 GB | Hanya untuk membangun ulang aset Uhud/Nabawi. Hasilnya sudah ada di `web/public/explore/media` |
| `data/explore/raw/` | — | Hanya untuk `node scripts/explore-osm.mjs --refresh` |

Jebakan:
- **Port 3000 dipakai dua hal.** `docker compose up` tanpa nama service juga menyalakan container `web` (build produksi, tidak hot-reload) di :3000. Untuk mengembangkan web, jalankan hanya `redis api worker` seperti di atas, atau hentikan container web (`docker compose stop web`). Menjalankan `next dev` di port lain (mis. 3100) memuat halaman, tetapi panggilan API gagal karena CORS hanya mengizinkan `APP_WEB_ORIGIN` (default `http://localhost:3000`).
- **Prompt AI ter-embed di binary Go**: setelah mengubah `internal/agent/prompts/*.md`, build ulang image api dan worker.
- **Cache penawaran hotel sandbox** 60 menit. Sebelum menguji ulang planner: `update offers set expires_at=now() where kind='stay' and supplier='sandbox' and expires_at>now();`
- Go tidak harus terpasang di host. Tes bisa dijalankan lewat Docker: `docker run --rm -v "$PWD:/src" -w /src -e CGO_ENABLED=0 golang:1.27-alpine go test ./...` (Git Bash: awali dengan `MSYS_NO_PATHCONV=1`).
- `npx eslint` belum jalan: repo masih memakai konfigurasi lama, sedangkan ESLint 9 butuh `eslint.config.*`. Ini masalah lama, bukan regresi.

### 0.2 Yang berubah sejak 24 November

| Area | Ringkasan | Dokumen |
|---|---|---|
| **Jelajah dipisah: Full (3D) dan Lite (2D)** | Dua rute terpisah, lihat §0.3 | — |
| Lite = "Perjalanan" | Reel film/foto layar penuh dari pack Niyvaru yang dibundel (tanpa request profil); peta 2D lama tetap ada di `?v=world` | `docs/explore/PERJALANAN_LITE.md`, `CERITA_2D.md` |
| Halaman trip `/c/[id]` | Bukan halaman gulir lagi, tapi "film" 5 adegan: Rencana → Penerbangan → Hotel → Hari demi hari → Paket | `docs/explore/HALAMAN_TRIP.md` |
| Transisi halaman trip | Awan diganti **mashrabiya**: kisi bintang delapan, hitam Kiswa dan kuningan, di tepi layar saat merencanakan; dua daun pintu menutup dengan segel Rihla di tengah saat pindah adegan (`web/src/features/trip/stage/Mashrabiya.tsx`) | `HALAMAN_TRIP.md` |
| Intent halaman (JEV) | `POST /conversations/{id}/intent` (`internal/intent/`): baris dari bar Rihla dibaca dulu (look/change/ask), dan hanya change/ask yang menjalankan planner gpt-4o-mini | `HALAMAN_TRIP.md` |
| Brand & desain | Web market Saudi bernama **Niyvaru** (AI tetap Rihla); sistem desain "Marmer, Kiswa, dan kuningan" | `docs/DESIGN.md` |
| Penjaga planner Umrah | Hotel Makkah >500 m ditolak untuk lansia/kursi roda/minta dekat; paket cadangan juga mematuhi aturan ini | `HALAMAN_TRIP.md` |

Kasus uji tunggal untuk menyetel prompt: Umrah dari Jakarta, 2 dewasa (ibu lansia), 9 malam, Maret 2027, USD 10.000, hotel dekat Haram. Model yang dipakai hanya `gpt-4o-mini` (OpenAI) dan JEV (OpenRouter).

### 0.3 Rute jelajah: Full dan Lite

Sebelumnya satu pengaturan `quality` dipakai untuk dua hal sekaligus: memilih 3D atau 2D, **dan** preset grafis mesin 3D. Akibatnya tombol "Ringan" di dalam 3D melempar ke reel 2D, sehingga 3D ringan tidak pernah bisa dipakai. Sekarang keduanya dipisah:

| Rute | Isi | Kode |
|---|---|---|
| `/explore` | Hanya memilih lalu redirect (query ikut). Pilihan tersimpan menang; kunjungan pertama memilih dari chip grafis (GPU diskrit → Full); link dari halaman trip (`sim`, `walk`, `near`) dan `v=world` selalu ke Lite | `features/explore/ExploreGate.tsx`, `features/explore/mode.ts` |
| `/explore/full` | Peta 3D (three.js, WebGPU/WebGL2). Di dalamnya ada **pilihan grafis Ringan/Penuh** yang hanya mengubah preset 3D (`engine/quality.ts`), plus tombol "Ringan · 2D" ke rute Lite | `app/explore/full/page.tsx` → `features/explore/Explorer.tsx`, `engine/` |
| `/explore/lite` | Reel Perjalanan (bawaan); `?plan=`/`?tour=` → cerita berpemandu; `?v=world`, `?place=`, `?hotel=` → dunia peta 2D. Tidak pernah memuat three.js | `app/explore/lite/page.tsx` → `features/lite/LiteExplore.tsx`, `features/lite/journey/`, `features/story/`, `features/world/` |

Penyimpanan di browser: `niyvaru.explore.mode` menyimpan pilihan pengalaman (full/lite); `niyvaru.explore.quality` sekarang **hanya** menyimpan preset grafis 3D. Nilai lama `quality=full` dimigrasikan otomatis menjadi mode Full. Label UI juga dipisah: `t.explore.mode.*` untuk 2D/3D, `t.explore.quality.*` untuk grafis 3D. Logika rute diuji di `web/tests/mode.test.ts`.

Kode bersama yang dipakai Lite dari folder explore (sengaja tidak dipindah): `engine/roadnet.ts`, `engine/city.ts` (tipe), `mediaPool.ts`, `mode.ts`.

### 0.4 Status tes (3 Desember 2026)

| Perintah | Hasil |
|---|---|
| `cd web && npx tsc --noEmit` | ✅ bersih |
| `cd web && npx vitest run` | ✅ 14 file, 90 tes |
| `go vet ./...` dan `go test ./...` (lewat Docker) | ✅ 22 paket ok, tanpa FAIL |
| Rute `/explore`, `/explore/full`, `/explore/lite` di `next dev` | ✅ terkompilasi dan merespons 200 |

**Belum diverifikasi manusia di browser:** animasi mashrabiya di `/c/[id]` (yang dicek baru render statisnya), redirect `/explore` → `/explore/full|lite`, dan performa 3D ringan yang sekarang bisa dipakai. Container `web` Docker lama masih berisi build sebelum perubahan ini, jadi build ulang dengan `docker compose up -d --build web`.

### 0.5 Langkah berikutnya yang disarankan

1. Cek visual di browser: `/c/<id>` (bingkai mashrabiya, pintu menutup/membuka antaradegan), `/explore` dari PC ber-GPU dan laptop biasa, dan tombol pindah mode di kedua arah.
2. Ukur fps 3D ringan (`/explore/full`, pilihan grafis Ringan) di laptop tanpa GPU diskrit.
3. Perbaiki konfigurasi ESLint (migrasi ke `eslint.config.mjs`).
4. Lanjutkan backlog §7 (prioritas 1: ETG live dan booking).

---

## 1. Ringkasan

Kora adalah agen perjalanan AI berbasis budget: Go API + Next.js. Satu kode, dua market (`MARKET=japan|saudi`). Fokus saat ini adalah **market Saudi (persona Rihla)** untuk Umrah dan ziarah Makkah–Madinah. Market Jepang dibekukan: berfungsi, tidak dikembangkan.

Fitur utama yang baru adalah **Jelajah 3D** di `/explore`. Isinya peta 3D Makkah dan Madinah dari data nyata (OpenStreetMap + elevasi) yang dirender dengan WebGPU, dengan Rihla sebagai pendamping yang *menggerakkan peta*:
- Terbang ke tempat yang dibicarakan.
- Menggambar rute sambil terbang menyusurinya.
- Melingkari radius dan menyebut hotel serta tempat makan di dalamnya.
- Mencari hotel/restoran asli.
- Memandu tur, dan membuka jalan kaki 3D di Uhud (Gaussian splat).
- Menyerahkan permintaan ke planner untuk dihitung paketnya.

**Tingkat kesiapan: eksperimental.** Layak untuk demo internal dan staging, belum untuk produksi (lihat §7).

## 2. Status per area

| Area | Status | Catatan |
|---|---|---|
| Planner paket (pipeline inti, market Saudi) | ✅ Berfungsi | Supplier masih **sandbox** (harga simulasi, hotel fiktif) |
| Market Jepang | ✅ Beku | Tidak diubah |
| Jelajah 3D — peta Makkah/Madinah (OSM + elevasi, WebGPU) | ✅ Berfungsi | Diuji visual di WebGL2 (headless); WebGPU asli belum diverifikasi manusia di banyak perangkat |
| 18 tipe bangunan + masjid utama 1:1 | ✅ | Blok yang belum dipetakan OSM **disimpulkan** (ditandai) |
| Hotel asli (1.005) + info | ✅ | Jarak jalan ke masjid = **perkiraan** dari poligon masjid |
| Restoran: makanan + kisaran harga | ⚠️ Estimasi | OSM tidak memuat harga; tabel estimasi per masakan/merek (§6) |
| Companion AI (model + tool peta) | ✅ | gpt-5-mini; cadangan berbasis aturan bila model gagal/lambat |
| Tur berpemandu (Madinah, Umrah pertama, seluruh perjalanan) | ✅ | Teks editorial berstatus draf |
| Jalan kaki 3D Uhud (splat) | ✅ | Dari paket `madinah-nabawi-uhud.zip`; video 1,5 GB sengaja tidak dipakai |
| **Integrasi hotel ETG (RateHawk)** | ⚠️ Sebagian, **mock** | Adapter ETG v3 (dump + incremental, search, hotelpage, prebook) dan mapping ke hotel di peta (§3a). Default `ETG_MODE=mock` karena belum ada API key. Belum: booking form/finish/status, cancel, dan planner masih sandbox |
| Staging (Docker Compose) | ✅ | `deploy/compose/docker-compose.staging.yml` + smoke test |
| CI (`.github/workflows/ci.yml`) | ✅ Dasar | Go (vet, test -race, govulncheck, sinkron SQL, integrasi store), web (sinkron tipe OpenAPI, typecheck, test, `next build`), build image Docker. Belum: golangci-lint, smoke test, e2e |

## 3. Arsitektur singkat

```
web (Next.js 15, React 19)                         api (Go, chi)
  /explore ── World (three.js WebGPU + TSL) ◄── GET  /api/v1/explore/profile   kota, landmark, 1.005 hotel, 681 tempat
           ── Director (aksi berurutan, tur) ◄── POST /api/v1/explore/resolve   klik → aksi (tanpa model)
           ── WalkView (splat Uhud)          ◄── POST /api/v1/explore/turn      pesan → NDJSON (aksi lalu ucapan)
  /c/[id]  ── planner workspace              ◄── /conversations, /runs …        pipeline inti (lihat docs/)
Postgres (Neon) · Redis · guardrails in-process · OpenAI (planner, companion) · OpenRouter (JEV)
```

Prinsip yang wajib dijaga (dari desain awal repo):
1. **Model tidak pernah menulis angka sendiri.** Jarak, menit, harga, dan jumlah dihitung kode. Companion memvalidasi setiap kalimat berangka terhadap hasil tool dan membuang yang tidak cocok (`internal/explore/companion.go`, *grounder*).
2. **Batas modul** dijaga `depguard` (`.golangci.yml`). `internal/explore` adalah modul aplikasi: tidak boleh mengimpor adapter.
3. Tipe TypeScript **digenerate dari `api/openapi.yaml`** (`cd web && npm run generate`).

### Peta folder fitur Saudi/3D

| Path | Isi |
|---|---|
| `internal/explore/` | Profil destinasi (`saudi.go`), data OSM ter-embed (`data/`, `osm.go`), eksekutor aksi (`exec.go`), companion LLM (`companion.go`), aturan cadangan (`intent.go`), test |
| `internal/transport/http/handlers/explore.go` | 3 endpoint explorer |
| `web/src/features/explore/` | UI (`Explorer.tsx`), director, store, suara, `engine/` (World, city, materials TSL, terrain, dem, sky, orb, models), `walk/` |
| `scripts/explore-osm.mjs` | Pipeline data OSM + elevasi |
| `web/public/explore/` | Data peta, tile elevasi, splat Uhud, audio (±25 MB) |
| `docs/explore/JELAJAH_3D.md` | Dokumentasi teknis fitur |

## 3a. Integrasi hotel ETG (RateHawk / worldota.net)

Sumber: dokumen dari CEO di `hotel-api/` (Integration and Certification Guidelines, Best Practices for APIv3, Certification Checklist, Maret 2025).

| Bagian | Path | Catatan |
|---|---|---|
| Port | `internal/ports/ports.go` (`HotelInventory`) | Static, Rates (hotelpage, pakai `hid`), Prebook |
| Adapter | `internal/adapters/etg/etg.go` | Basic auth `KEY_ID:API_KEY`. Dump zstd difilter ke area peta dan disimpan di `ETG_CACHE_DIR` (dump penuh mingguan, incremental harian, tetap memakai cache bila ETG gagal). `Lowest` (serp/hotels, 300/chunk) sudah ada untuk planner |
| Mock | `internal/adapters/etg/mock.go` + `mockdata/` | ETG palsu di dalam proses, bentuk respons sama. Data dari `node scripts/etg-mock-dump.mjs` (diturunkan dari hotel OSM dengan ejaan/koordinat berbeda + hotel di luar peta + `test_hotel_do_not_book`) |
| Mapping | `internal/explore/supplier.go` | Nama (bobot IDF per kota, lipat transliterasi Taibah/Taiba, Eiman/Iman, angka harus sama) + jarak (≤400 m, makin jauh makin ketat), satu-ke-satu. Hotel peta yang cocok mendapat `supplier`; yang tidak cocok tetap seperti semula; hotel ETG yang tidak ada di peta **tidak** ditambahkan. Pada fixture mock: presisi/recall 0,994 (2 "meleset" = hotel yang dipetakan dua kali di OSM) |
| API | `POST /api/v1/explore/hotels/{id}/rates`, `…/prebook` | Rate tidak di-cache (anjuran ETG). Pajak `included_by_supplier=false` dipisah dari total. Deadline batal dalam UTC |
| Web | `web/src/features/explore/HotelSupplier.tsx` | Kartu hotel: info ETG + label "Data mock", form tanggal/tamu/kewarganegaraan, daftar rate, prebook + pemberitahuan kenaikan harga |

**Mengaktifkan live:** isi `ETG_MODE=live`, `ETG_KEY_ID`, `ETG_API_KEY` di `.env`, lalu restart api. Pertama kali, dump diunduh di background (peta tetap jalan; kartu ETG muncul setelah selesai). Pasang volume untuk `ETG_CACHE_DIR` agar dump tidak diunduh ulang setiap deploy. IP server harus di-whitelist ETG (Best Practices §1.4).

**Belum dikerjakan (perlu keputusan bisnis):** model pembayaran (`deposit` B2B / `now` / `hotel`) → endpoint booking form/finish/status (+ webhook), cancel, retrieve bookings, email konfirmasi; peta status booking; mengganti sandbox di planner dengan ETG (`Lowest`); sertifikasi (checklist di `hotel-api/`).

## 4. Menjalankan

### Lokal (pengembangan)

```sh
docker compose up -d --build redis api worker       # api :8080 (membaca .env)
cd web && npm install && npm run dev                 # web :3000 → http://localhost:3000/explore
```

`.env` minimal: `OPENAI_API_KEY`, `OPENROUTER_API_KEY`, `NEON_DB_URL` (lihat `.env.example`).

> **Jebakan Windows:** bila ada variabel environment `OPENAI_API_KEY` di tingkat User/System, `go run ./cmd/api` di host akan memakainya, bukan nilai di `.env` (config tidak menimpa env yang sudah ada). Gejalanya: companion selalu "mode rules" dengan 429 kuota. Jalankan lewat Docker (aman) atau hapus variabel itu.

### Staging

```sh
cp .env.staging.example .env.staging   # isi: URL HTTPS, kunci acak ≥32 karakter, key staging, DB staging
docker compose -f deploy/compose/docker-compose.yml -f deploy/compose/docker-compose.staging.yml \
  --env-file .env.staging up -d --build redis api worker web
scripts/smoke-staging.sh                # atau API=… WEB=… scripts/smoke-staging.sh untuk server
```

Catatan staging:
- `APP_ENV=staging` mengaktifkan cookie *secure*. Pasang reverse proxy HTTPS (Caddy/Nginx/Traefik) di depan port 3000 dan 8080. Web dan API sebaiknya **satu situs** (mis. `staging.example.com` dan `api.staging.example.com`) agar cookie sesi SameSite=Lax terkirim.
- `NEXT_PUBLIC_API_URL` di-*bake* saat build web: ubah lalu build ulang.
- Gunakan database dan API key **terpisah** dari produksi. Terapkan `db/schema.sql` dan `db/seed.sql` ke database staging.
- Diverifikasi 24 Nov 2026 secara lokal: stack staging penuh (4 container, termasuk web dari image produksi) lulus seluruh `scripts/smoke-staging.sh`.

### Test

| Perintah | Cakupan |
|---|---|
| `go test ./...` | Unit Go, termasuk 13 test explorer (geo, rute, radius, grounding angka, intent, data OSM asli, jaring pengaman) |
| `go vet ./...` | — |
| `cd web && npx tsc --noEmit && npx vitest run` | Typecheck + unit web (9) |
| `scripts/smoke-staging.sh` | API + explorer + companion + aset web pada stack yang berjalan |

Semua hijau pada 24 Nov 2026.

## 5. Data & lisensi (wajib dibaca sebelum rilis publik)

| Data | Lisensi / sumber | Kewajiban |
|---|---|---|
| Peta (bangunan, jalan, POI) | OpenStreetMap, **ODbL** | Atribusi "© OpenStreetMap contributors" (sudah tampil). Data turunan yang dibagikan harus tetap ODbL |
| Elevasi | Terrain Tiles (Mapzen/AWS open data) | Atribusi sumber (di layar Kredit) |
| Rekaman Uhud & audio Nabawi | YouTube "Impressions from Everywhere", **CC BY** | Atribusi + keterangan perubahan (sudah). **Risiko:** video diunduh dengan yt-dlp, yang tidak sejalan dengan ToS YouTube (lihat `docs/explore/KREDIT-DAN-LISENSI.md`). Sebaiknya minta file asli ke kreator sebelum rilis publik |
| Google Maps | **Tidak dipakai** | ToS melarang menyalin data peta; 3D Tiles hanya lewat tile berbayar |

Memperbarui data peta: `node scripts/explore-osm.mjs --refresh`, lalu build ulang api (data ter-embed) dan web.

## 6. Keputusan penting & alasannya

- **Harga restoran adalah estimasi** dari tabel masakan/merek di `scripts/explore-osm.mjs` (`BRANDS`, `CUISINE`). Acuannya situs pihak ketiga yang tidak resmi (Al Baik ±SAR 15–35, food court hotel 20–45, restoran menengah 60–160). UI dan Rihla selalu menyebutnya estimasi.
- **Bangunan perkiraan**: OSM baru memetakan ±3 ribu bangunan di Makkah dan ±1,3 ribu di Madinah. Sisanya (±36 ribu) disimpulkan di sepanjang jalan asli, dimulai dari yang terdekat ke masjid, dan diberi label jujur.
- **Hotel di peta = OSM asli, dipetakan ke ETG bila cocok (§3a); hotel di planner = sandbox fiktif.** Planner belum memakai ETG (§7, prioritas 1).
- **Jaring pengaman companion**: bila pengguna jelas meminta rute/radius/hotel/makanan/harga/tur tapi model lupa memanggil tool-nya, aturan menjalankannya. Rihla tidak bisa mengaku melakukan sesuatu yang tidak terjadi.

## 7. Risiko, utang teknis, dan backlog (berurutan prioritas)

| # | Item | Ukuran | Alasan |
|---|---|---|---|
| 1 | **Selesaikan ETG**: kunci API live, booking (form → finish → status/webhook) sesuai model pembayaran, cancel, ganti sandbox di planner dengan ETG, sertifikasi (§3a) | L | Inti nilai bisnis "AI bisa booking, orang lihat aslinya" |
| 2 | Uji WebGPU nyata di perangkat target (Chrome/Edge desktop, Android, iOS Safari 26+) dan ukur fps; tambah mode "ringan" | M | Hanya WebGL2 headless yang diuji otomatis |
| 3 | Tinjauan konten oleh ahli: teks tempat, tur, hotspot Uhud (berstatus draf) | M | Konten keagamaan harus akurat |
| 4 | Lisensi video Uhud/Nabawi (minta file asli ke kreator) | S | Risiko ToS sebelum rilis publik |
| 5 | CI: tambah golangci-lint (depguard) dan job smoke test terhadap staging setelah deploy | S | Lint dan smoke saat ini manual |
| 6 | Tes e2e (Playwright) untuk alur explorer + companion | M | Tidak ada tes UI otomatis |
| 7 | Kartu info versi mobile (kini hanya ≥768 px; mobile mengandalkan gelembung bicara) | S | UX mobile |
| 8 | Kualitas data OSM: nama hanya Arab, entri keliru (hotel bernama "hotel", parkir bertanda hotel); daftar blokir + transliterasi | S | Kebersihan data |
| 9 | Harga restoran nyata (sumber berlisensi/kemitraan) untuk menggantikan estimasi | M | Akurasi |
| 10 | Budget performa: peta ±2,4 MB + elevasi 3,6 MB per kota; pertimbangkan tiling/streaming dan kompresi | M | Waktu muat di jaringan lambat |

## 8. Yang belum ada (40% sisanya dari standar penuh)

- Deploy otomatis (CD) ke staging/produksi; CI baru sampai build image.
- Monitoring/alerting (log terpusat, metrik, uptime), *runbook* insiden.
- Audit keamanan & privasi (pentest, review UU PDP untuk riwayat percakapan companion, rate limit per IP di depan proxy).
- Load test dan target SLO.
- Audit aksesibilitas (keyboard/screen reader untuk peta 3D).
- Dokumentasi API publik selain `api/openapi.yaml`.
- Backup/restore database staging, rotasi kunci.

## 9. Kontak & akses (isi oleh pemilik proyek)

| Hal | Pemilik / lokasi |
|---|---|
| Pemilik produk | _isi_ |
| API key OpenAI / OpenRouter (staging) | _isi_ — jangan pakai key produksi |
| Database Neon (branch staging) | _isi_ |
| Server staging + domain + TLS | _isi_ |
| Dokumentasi API hotel internal | _isi_ (dibutuhkan untuk backlog #1) |
