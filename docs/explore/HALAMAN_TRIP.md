# Halaman perjalanan `/c/<id>`: film yang memandu (Desember 2026)

Halaman percakapan tidak lagi bergulir (scroll). Isinya satu adegan penuh layar pada satu waktu (`web/src/features/trip/stage/`). Antaradegan, dua daun pintu mashrabiya (kisi bintang delapan, hitam Kiswa dan kuningan) menutup dengan segel Rihla di tengah, lalu membuka. Navigasi ada di rel atas (Rencana · Penerbangan · Hotel · Hari demi hari · Paket), dan bar Rihla ada di bawah.

Komponen lama (`Letter.tsx`, `Stays.tsx`, `Plan.tsx › Days/Packages/Simulate/RihlaBar`, `features/workspace/Stage.tsx`, `ConversationWorkspace.tsx`) tidak dihapus, tetapi tidak dipakai lagi oleh rute ini.

## Adegan

| # | Adegan | Berkas | Isi |
|---|---|---|---|
| 0 | Rencana | `Brief.tsx` + `stage/Mashrabiya.tsx` | Trip sebagai satu kalimat yang setiap bagiannya bisa diketuk, dibingkai kisi mashrabiya di semua tepi (dengan kilau cahaya yang merayap pelan). *Susun perjalanan saya* menutup pintu mashrabiya, lalu membuka adegan penerbangan. |
| 1 | Penerbangan | `stage/FlightScene.tsx` | Peta dunia dari titik emas dengan busur kota asal → Jeddah. Selama Rihla mencari, pesawat terus terbang di busur, kartu tiket tampil sebagai skeleton, dan teks "Rihla sedang mencari penerbangan dari …" muncul. Saat harga tiba, tiket masuk dari kanan, dengan yang dipakai paket di atas. *Mendarat di Makkah* menukik ke Jeddah, lalu pintu mashrabiya menutup. |
| 2 | Hotel | `stage/StaysScene.tsx` | Peta kota (Canvas 2D, `MapView`), kamera jatuh dari seluruh lembah ke hotel terpilih. Rute jalan ke pintu masjid tergambar mengikuti jalan sungguhan (RoadNet) dengan cahaya yang berjalan. Cincin 1 km dan semua tempat di dalamnya tampil sebagai titik berwarna per kelompok. Panel kiri berisi hotel (foto, menit jalan, paket yang memakai) dan kartu tempat dalam 1 km; restoran tampil lebih dulu dan mengetuk kartu menggambar rute ke tempat itu. Panel kanan berisi hotel lain yang dipertimbangkan Rihla; memilih satu menerbangkan kamera ke sana, dan *Pilih hotel ini* meminta Rihla menyusun ulang paket. Ada pilihan Makkah/Madinah. |
| 3 | Hari demi hari | `stage/PlanScene.tsx`, `stage/places.ts` | Setiap hari digambar di tempatnya, bukan sebagai teks: hotel paket, lalu tempat-tempat hari itu sebagai pin bernomor (Haram, Nabawi, Quba, Uhud, Qiblatain, Jabal Nur, Arafah, stasiun, bandara, dan seterusnya; koordinat dari `internal/explore/saudi.go`). Jarak dekat ditempuh jalan kaki lewat jalan sungguhan; jarak jauh ditempuh mobil sebagai busur. Hari berputar sendiri (7,5 dtk per hari) dan strip foto di bawah melompat ke hari mana pun. Hari di kota lain berpindah peta. |
| 4 | Paket | `stage/PackagesScene.tsx` | Kartu paket di kanan. Paket yang dipegang langsung disimulasikan di peta: hotel Makkah dengan jalan ke Haram, lalu hotel Madinah dengan jalan ke Nabawi, bergantian. Tersedia *Rincian harga* (`PackageSheet`) dan *Simulasi penuh* (Lite, hotel dari paket itu). |

Film berjalan sendiri pada rencana pertama dalam kunjungan itu: dari penerbangan ke hotel ke hari demi hari ke paket, masing-masing setelah bagian berikutnya siap. Film berhenti berjalan sendiri begitu tamu menyentuh adegan. Tombol *Lanjut* memperlihatkan hitung mundurnya.

Kata-kata Rihla menjadi **subtitle** per adegan (lihat narator di bawah). Subtitle hilang sendiri setelah 11 detik. Di adegan hari demi hari, subtitle ada di kartu hari.

## Dua model, satu alur

| | JEV (system 1, `typesafe/jev-1.13`, OpenRouter) | gpt-4o-mini (system 2, OpenAI) |
|---|---|---|
| Sifat | Keputusan berupa pilihan/ya-tidak dengan probabilitas, ±0,6 dtk, tanpa teks | Bernalar, memakai tools, menulis |
| Dipakai untuk | Router intent percakapan (`pipeline/understand.go`); **intent halaman** (`internal/intent`, baru); rubrik verifikasi narasi | Planner (tools: cari penerbangan/hotel, rencana harian, paket); ekstraksi slot; narator; fallback router |

**Intent halaman** (`POST /conversations/{id}/intent`): setiap baris dari bar Rihla dibaca JEV lebih dulu.
- `look`: hanya ingin melihat sesuatu yang sudah ada di rencana ("restoran dekat hotel saya di Madinah", "hari ke-8 ke mana saja?", "berapa total paket nyaman?"). Film pindah ke adegan, kota, kelompok tempat, paket, atau hari yang dimaksud, dan **tidak ada run planner**.
- `change`: rencana harus berubah ("hotel lebih dekat", "kurangi semalam"). Film pindah ke bagian yang akan berubah, lalu gpt-4o-mini menjalankan run.
- `ask`: pertanyaan yang jawabannya tidak ada di rencana (visa, ibadah). Pertanyaan ini masuk ke run.

Aturan deterministik di atas jawaban JEV:
- "hari ke-N" tanpa kata perubahan dianggap `look` di adegan hari.
- Pertanyaan (berakhir "?") tanpa kata perubahan, saat JEV ragu, dianggap `look`.
- Perubahan malam diarahkan ke adegan hari demi hari.
- Tanpa JEV atau saat JEV ragu, defaultnya `change`, artinya perilaku lama: pesan masuk ke planner.

**Narator** (`narrator-v5`): bukan surat lagi, melainkan lima paragraf bertag `[summary] [flights] [stays] [plan] [packages]`, satu atau dua kalimat masing-masing, 60–120 kata. Aturan angka dan kejujuran tetap berlaku, dan JEV tetap memeriksanya dengan rubrik. Halaman membaca tag lewat `stage/model.ts › captions`; narasi lama tanpa tag menjadi ringkasan.

Gagasan berikutnya untuk knowledge AI yang cocok dengan halaman ini:
- JEV memilih hotel/paket yang dimaksud tamu ("yang tadi", "yang paling dekat") dari daftar di layar.
- JEV menilai apakah sebuah pertanyaan bisa dijawab dari data adegan, tanpa planner.
- gpt-4o-mini menulis keterangan singkat per hari dan per tempat dari knowledge pack.

## Penjaga AI untuk kasus uji (umrah, lansia, dekat Haram)

Di `internal/tools/planning.go`:
- `too_far_to_walk`: hotel Makkah >500 m ditolak untuk tamu lansia, berkursi roda, atau yang minta dekat masjid.
- `cheaper_walkable_stay`: hotel ≤500 m yang termurah wajib disertakan bila tidak ada paket yang muat.
- `invalid_plan` Umrah: hari perpindahan ke Madinah harus sesuai jumlah malam di Makkah. Sekarang kesalahan jumlah hari menyebut indeks hari yang hilang.
- **Baru:** saat planner kehabisan langkah tanpa `build_packages`, pipeline membangun paket sendiri (`BuilderInput` tanpa seleksi). Jalur cadangan ini sekarang juga hanya memakai hotel ≤500 m untuk tamu tersebut. Sebelumnya jalur ini sempat memilih Anjum (680 m).

## Data sandbox

- `sandbox.AlwaysAvailable = true` (`internal/adapters/sandbox/sandbox.go`): semua hotel sandbox selalu tersedia di semua tanggal, untuk demo. Atur ke `false` untuk menguji jalur "penuh".
- 29 hotel mitra Niyvaru dengan nama yang sama persis dengan Niyvaru pack.
- Penawaran hotel di-cache 60 menit di tabel `offers`. Sesudah data sandbox diubah, jalankan:

```sql
update offers set expires_at=now() where kind='stay' and supplier='sandbox' and expires_at>now();
```

## Database

Tidak ada perubahan skema yang dibutuhkan. Adegan, pilihan hotel yang sedang dilihat, dan hari yang sedang diputar hanya hidup di halaman (`stage/store.ts`). Intent halaman tidak disimpan. Bila nanti knowledge AI butuh jejak navigasi (misalnya apa yang dilihat tamu sebelum bertanya), tempat yang paling cocok adalah tabel baru `page_events (conversation_id, scene, target, created_at)`.
