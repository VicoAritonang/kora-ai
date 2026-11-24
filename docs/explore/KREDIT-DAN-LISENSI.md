# Kredit dan lisensi

## Video (bahan utama)

Kanal YouTube "Impressions from Everywhere" (https://www.youtube.com/channel/UCKtSf2S2wc8fnEHpS1ZV-eA). Kedua video bertanda **Creative Commons Attribution license (reuse allowed)** di halamannya.

| Zona | Video | Direkam | Arsip halaman |
|---|---|---|---|
| Masjid Nabawi | [4K 60fps] - MEDINA PROPHET MOSQUE - A WALK under a FULL MOON — https://www.youtube.com/watch?v=32laC2Iu9dA | 26 Nov 2023, 17.00 | https://web.archive.org/web/20261117032217/https://www.youtube.com/watch?v=32laC2Iu9dA |
| Jabal Uhud | [4K 60fps] - MEDINA MOUNT UHUD - A WALK — https://www.youtube.com/watch?v=Goz6rB6fLBA | 26 Nov 2023, 14.00 | https://web.archive.org/web/20261117032327/https://www.youtube.com/watch?v=Goz6rB6fLBA |

Bukti lisensi yang disimpan 17 November 2026 ada di `licenses/`: tangkapan layar halaman dengan penanda lisensi (`*.png`) dan salinan halamannya (`*.html`).

**Perubahan yang dilakukan** (wajib disebut menurut CC BY): dipotong, distabilisasi, wajah diburamkan, di-encode ulang, dipisah menjadi video dan audio. Untuk Uhud, dibuat juga rekonstruksi 3D (Gaussian splat) dari rekaman yang sama.

**Kewajiban saat dipakai di proyek lain:**
- Atribusi harus tetap tampil kepada penonton: nama kanal, judul atau tautan video, nama lisensi, dan keterangan perubahan. Layar "Kredit" di halaman contoh sudah memenuhinya; kalau halaman contoh tidak dipakai, sediakan yang setara.
- Jangan memberi kesan bahwa kreator video mendukung proyekmu.

**Catatan cara perolehan:** file diunduh dari YouTube dengan yt-dlp atas keputusan pemilik proyek. Cara ini tidak sejalan dengan ketentuan layanan YouTube, walau lisensi videonya CC BY. Permintaan file asli kepada kreator belum dikirim per 19 November 2026.

## Perangkat lunak

| Perangkat lunak | Lisensi | Dipakai untuk |
|---|---|---|
| three.js 0.187 | MIT | Renderer (WebGPU, cadangan WebGL2) |
| Gaussian Splat Lite 1.9.0 | Apache-2.0 | Menampilkan splat, membuat SOG ber-LOD |
| Brush 0.3.0 | Apache-2.0 | Training splat (di PC pengembangan, tidak ikut paket) |
| COLMAP 4.2.1 | BSD | Posisi kamera (di PC pengembangan, tidak ikut paket) |
| FFmpeg | LGPL/GPL | Pengolahan video (di PC pengembangan, tidak ikut paket) |
| CenterFace (lewat deface), YOLO11 (ultralytics) | MIT; AGPL-3.0 | Deteksi wajah dan orang saat pengolahan (tidak ikut paket) |

## Kepantasan

Interior Masjid Nabawi dan Raudhah sengaja tidak ditampilkan. Teks keterangan tempat masih draf dan harus ditinjau orang yang paham sebelum ditampilkan kepada jamaah.
