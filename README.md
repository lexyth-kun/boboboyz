# DJ BoboBoyz — Official EPK (boboboyz.biz.id)

Microsite EPK duo **DJ Valent & DJ G-Blo** (`@djboboboyz`) — *50% DJ, 50% Gimmick, 100% Boboboyz*.
Panggung 3D WebGL interaktif yang dikendalikan scroll, mengikuti Tabel 4.4 laporan PKL.

**Stack:** Vite · Vanilla JS · three.js (custom GLSL) · GSAP ScrollTrigger · Lenis · Web Audio API

## Menjalankan

```bash
npm install
npm run dev       # http://localhost:4183
npm run build     # → dist/ (statis, siap Cloudflare Pages)
npm run preview   # uji hasil build di http://localhost:4183
```

**Cloudflare Pages:** build command `npm run build`, output directory `dist`.
`public/_headers` (cache + header keamanan), `public/robots.txt`, `public/sitemap.xml` dan `404.html` ikut tersalin ke `dist/`.

## Struktur

| Bagian | File |
| --- | --- |
| Panggung 3D, kamera scroll, bloom | `src/three/stage.js` |
| Booth: CDJ jog-wheel + vinyl ber-ulir, cincin OLED, EQ melingkar, mixer + VU, speaker | `src/three/booth.js` |
| Shader LED wall dot-matrix, beam volumetrik, haze, partikel | `src/three/fx.js` |
| Tekstur kanvas (label vinyl, layar deck, teks LED) | `src/three/textures.js` |
| Groove 128 BPM + AnalyserNode | `src/audio/groove.js` |
| Loader model `.glb` (opsional) | `src/modelLoader.js` |
| Form booking WhatsApp, showreel, galeri, tombol jeda gerak | `src/ui/*.js` |

Koreografi scroll: **Hero** (sudut atas deck) → **01 Deck** (top-down, piringan "dibongkar" berlapis) →
**02 Booth** (sapuan samping meja) → **03 Lantai Dansa** (sudut rendah ke booth, LED wall, beam).

## Aset

- Foto: `05_Foto_Kurasi_Sumber_Terpercaya` (Pexels & Wikimedia Commons) → WebP di `public/assets/img/`
  lewat `npm run assets` (`scripts/convert-assets.sh`, memakai ffmpeg + libwebp).
- **Showreel `public/assets/video/showreel-80proof.mp4` saat ini adalah montase SEMENTARA**
  (foto kurasi + groove sintetis 128 BPM, dibuat oleh `scripts/make-showreel.sh`), bukan rekaman asli.
  Ganti dengan recap CapCut 80proof.ultra yang asli cukup dengan menimpa file dengan nama yang sama
  (MP4 H.264, 9:16) dan `showreel-poster.webp`. Kode tidak perlu diubah.
- Foto profil DJ Valent & DJ G-Blo belum tersedia, jadi kartu profil memakai monogram. Foto stok duo DJ
  hanya dipakai sebagai suasana panggung dan tidak diberi label nama.

## Model GLB (opsional)

1. Taruh `cdj-deck.glb` dan `dj-mixer.glb` di `public/assets/models/`.
2. Ubah `enableGlbModels: true` di `src/modelLoader.js` (atau uji cepat dengan `?glb=1`).
3. Model otomatis diskalakan ke bounding box mesh prosedural dan dimasukkan ke slot yang sama
   (`slot-deckA`, `slot-deckB`, `slot-mixer`), jadi animasi GSAP ScrollTrigger tetap berlaku.
   Node bernama `Platter` ikut berputar 33⅓ rpm.

Selama flag `false`, tidak ada request ke `/assets/models/` (console bersih).

## Aksesibilitas & performa

- `prefers-reduced-motion` dihormati (tanpa Lenis, tanpa animasi otomatis); tombol ⏸ di nav menjeda semua gerak.
- Denyut visual mengikuti kick 128 BPM (≈2,1 Hz, envelope halus), jadi tidak ada kedipan di atas 3 Hz.
- Panggung 3D dimuat sebagai chunk terpisah dan berhenti render saat konten EPK menutupi layar.
- Showreel baru dimuat saat tombol putar ditekan; foto galeri `loading="lazy"`.
