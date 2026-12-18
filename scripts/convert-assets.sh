#!/bin/sh
# Foto galeri dari rekaman panggung asli DJ BoboBoyz -> WebP di public/assets/img
# Jalankan dari root proyek:  npm run assets
# Setiap foto = satu frame tertajam (dipilih dengan ffmpeg blurdetect + inspeksi visual).
set -e
FF="${FFMPEG:-/Users/lexyth/.local/bin/ffmpeg}"
SRC="${ASSET_SRC:-/Users/lexyth/Desktop/03_Laporan-PKL-UMT/Fokus Website/Aset_Karya_Asli_Klien/03_DJ-BoboBoyz-dan-80proof}"
OUT="public/assets/img"
POSTER="public/assets/video/showreel-poster.webp"
CLUB="$SRC/djboboboyz_20261217_172602772.mp4"   # club night
BRAND="$SRC/djboboboyz_20261217_172414041.mp4"  # brand activation
mkdir -p "$OUT"

# photo <video> <detik> <nama> <crop thumb w:h:x:y> <lebar thumb>
# -> <nama>-1080.webp (frame utuh 1080x1920 untuk lightbox) + <nama>-<lebar>.webp (potongan untuk grid)
photo() {
  "$FF" -hide_banner -loglevel error -y -ss "$2" -i "$1" -frames:v 1 \
    -vf "scale=1080:1920:flags=lanczos" -c:v libwebp -quality 80 -compression_level 6 -preset photo "$OUT/$3-1080.webp"
  "$FF" -hide_banner -loglevel error -y -ss "$2" -i "$1" -frames:v 1 \
    -vf "crop=$4,scale=$5:-2:flags=lanczos,unsharp=3:3:0.3" -c:v libwebp -quality 78 -compression_level 6 -preset photo "$OUT/$3-$5.webp"
}

photo "$CLUB"  38.000 duo-booth    1080:560:0:520  960
photo "$CLUB"  27.867 crowd-lights 1080:1920:0:0   640
photo "$CLUB"  15.000 cdj-point    1080:1080:0:340 640
photo "$CLUB"  17.267 deck-hands   1080:1080:0:560 640
photo "$CLUB"  43.167 booth-view   1080:1080:0:500 640
photo "$BRAND" 27.867 brand-booth  1080:560:0:500  960
photo "$BRAND" 25.967 controller   1080:1080:0:640 640
photo "$CLUB"   1.467 pyro-laser   1080:1080:0:300 640
photo "$CLUB"  42.400 led-wall     1080:1080:0:480 640

# Poster showreel 9:16 (frame duo di booth)
"$FF" -hide_banner -loglevel error -y -ss 38.000 -i "$CLUB" -frames:v 1 \
  -vf "scale=720:1280:flags=lanczos,unsharp=3:3:0.3" -c:v libwebp -quality 80 -compression_level 6 -preset photo "$POSTER"

ls -la "$OUT" "$POSTER"
