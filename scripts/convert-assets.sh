#!/bin/sh
# Konversi foto kurasi asli (05_Foto_Kurasi_Sumber_Terpercaya) -> WebP tajam & ringan di public/assets/img
# Jalankan dari root proyek:  npm run assets
set -e
FF="${FFMPEG:-/Users/lexyth/.local/bin/ffmpeg}"
SRC="${ASSET_SRC:-/Users/lexyth/Desktop/Laporan PKL/Aset Logo Kunproduction & Foto Brand_Adrian Ali Muthi/05_Foto_Kurasi_Sumber_Terpercaya}"
OUT="public/assets/img"
mkdir -p "$OUT"

DUO="$SRC/Pexels_DJ_Duo_Nightclub_Stage.jpg"          # 1600x1067
RED="$SRC/Pexels_DJ_Booth_Red_Lights_Crowd.jpg"       # 1600x2133
CDJ="$SRC/Wikimedia_DJ_Console_Pioneer_CDJ.jpg"       # 598x506
TT="$SRC/Wikimedia_DJ_Turntable_Club_Crowd.jpg"       # 1280x611

webp() { # in out filter quality
  "$FF" -hide_banner -loglevel error -y -i "$1" -vf "$3" -c:v libwebp -quality "${4:-80}" -compression_level 6 -preset photo "$2"
}

# Foto utuh (2 ukuran: besar untuk lightbox, kecil untuk grid/tekstur)
webp "$DUO" "$OUT/stage-duo-1600.webp"      "scale=1600:-2:flags=lanczos"
webp "$DUO" "$OUT/stage-duo-800.webp"       "scale=800:-2:flags=lanczos,unsharp=3:3:0.4"
webp "$RED" "$OUT/booth-red-1200.webp"      "scale=1200:-2:flags=lanczos"
webp "$RED" "$OUT/booth-red-600.webp"       "scale=600:-2:flags=lanczos,unsharp=3:3:0.4"
webp "$CDJ" "$OUT/cdj-console-598.webp"     "scale=598:-2:flags=lanczos,unsharp=3:3:0.35" 84
webp "$TT"  "$OUT/turntable-floor-1280.webp" "scale=1280:-2:flags=lanczos"
webp "$TT"  "$OUT/turntable-floor-640.webp"  "scale=640:-2:flags=lanczos,unsharp=3:3:0.4"

# Crop detail dari foto yang sama (tetap foto asli, dipotong untuk ritme galeri)
webp "$DUO" "$OUT/detail-mixer-800.webp"    "crop=600:360:1000:520,scale=800:-2:flags=lanczos"
webp "$RED" "$OUT/detail-lasers-800.webp"   "crop=1400:1050:100:280,scale=800:-2:flags=lanczos"
webp "$TT"  "$OUT/detail-vinyl-640.webp"    "crop=520:290:30:321,scale=640:-2:flags=lanczos,unsharp=3:3:0.5" 84
webp "$DUO" "$OUT/detail-rig-800.webp"      "crop=640:440:960:0,scale=800:-2:flags=lanczos"

ls -la "$OUT"
