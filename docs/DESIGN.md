# Niyvaru — sistem desain web

Produk: **Niyvaru** (brand). AI pendamping: **Rihla**. Target: pelancong Umrah dengan budget ±USD 3.000+.
Konstanta brand ada di `web/src/lib/market.ts` (`BRAND`, `AGENT`).

## Arah: "Marmer, Kiswa, dan kuningan"

| Token | Hex | Peran |
|---|---|---|
| `paper` (marmer) | `#f4f4f1` | Permukaan baca utama (lantai Haram) |
| `card` | `#fcfcfa` | Kartu, panel |
| `ink` / `brand` | `#16140f` | Teks dan tombol utama di atas marmer |
| `night` (Kiswa) | `#0f0e0b` | Hero, explorer, bagian imersif |
| `gold` | `#cfb27f` | Kuningan di atas latar gelap (garis, label kecil, highlight) |
| `brass` | `#8a6936` | Kuningan untuk teks di atas marmer (lolos AA) |
| `live` (kubah hijau) | `#2e6a54` | Harga live, konfirmasi, status selesai |
| `est` / `bad` | `#93622a` / `#a2382c` | Estimasi / kekurangan |

Kuningan hanya untuk garis rambut, label, dan sorotan, tidak pernah untuk blok warna besar.

## Tipografi

- **Display:** Bodoni Moda (sumbu `opsz`). Kontras tebal-tipisnya merujuk goresan kalam pada kaligrafi Kiswa. Dipakai besar, ringan, rapat (`tracking -0.025em` s.d. `-0.035em`), jangan di bawah ±22px.
- **Body:** Geist. 15–17px, line-height 1.6–1.75.
- **Data/label:** Geist Mono, huruf kapital kecil (`.eyebrow`), untuk kode penerbangan, jam, harga kecil, dan eyebrow.
- **Arab:** Amiri (`.font-arabic`).

`.font-display`, `.eyebrow`, `.tnum`, `.font-arabic` berada di `@layer components` agar utilitas Tailwind (`tracking-*`, `text-*`) tetap menang.

## Elemen khas

1. **Kalimat hidup** (`features/landing/TripSentence.tsx`): perjalanan ditulis sebagai satu kalimat Bodoni yang kata-katanya bisa dipilih (native `<select>`). Rihla membacakan kalimat yang sama di halaman rencana (`Stage › BriefPanel`); garis bawah putus-putus menandai asumsi.
2. **Segel Rihla** (`features/orb/Orb.tsx`): medali Kiswa dengan bintang delapan (dua persegi kuningan). Diam = bergeser pelan, berpikir = berputar berlawanan, bertindak = cincin, selesai = inti hijau. API `<Orb mode size>` tidak berubah.
3. **Gambar asli dari mesin 3D** (`components/scene/Backdrop.tsx`, `public/media/*.webp`): hero memakai render Makkah/Madinah dari model 3D Niyvaru sendiri (OSM + elevasi), di-grade ke arah Kiswa, dengan grain dan drift lambat. Jeddah belum dimodelkan, jadi memakai pegunungan Hijaz, bukan foto kota lain. Pasar Jepang tetap memakai `Scene` gambar-kode.

## Komponen bersama

`components/ui`: `Button`/`buttonClass` (primary, outline, light, glass, ghost, danger), `Arrow`, `Badge` (mono pill), `Kicker`, `Tabs` (garis bawah), `Sheet`, `Switch`, `Reveal`.
`components/scene/PageHero.tsx`: pembuka semua halaman sekunder.

## Memperbarui gambar hero

Gambar diambil dari `/explore` di mode dev (`window.__world` tersedia): sembunyikan HUD, label (`setLayers`), `pins`, dan `orb`, lalu `flyTo(id, "wide")`. Simpan WebP lebar 1800px (hero 2400px), kualitas ±74.
