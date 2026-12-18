#!/bin/sh
# Showreel 9:16 dari rekaman panggung asli DJ BoboBoyz (club night, brand activation, lineup 80proof.ultra).
# Output: public/assets/video/showreel-80proof.mp4 (H.264 + AAC, 720x1280, 30 fps, faststart, target <= 10 MB).
# Audio memakai musik recap club night agar tetap satu alur.
set -e
FF="${FFMPEG:-/Users/lexyth/.local/bin/ffmpeg}"
SRC="${ASSET_SRC:-/Users/lexyth/Desktop/03_Laporan-PKL-UMT/Fokus Website/Aset_Karya_Asli_Klien/03_DJ-BoboBoyz-dan-80proof}"
CLUB="$SRC/djboboboyz_20261217_172602772.mp4"
BRAND="$SRC/djboboboyz_20261217_172414041.mp4"
BRAND2="$SRC/djboboboyz_20261217_172430984.mp4"
FLYER="$SRC/80proof_ultra_20261217_173010856.mp4"
OUT="public/assets/video/showreel-80proof.mp4"

V='scale=720:1280:flags=lanczos,fps=30,setsar=1,format=yuv420p,setpts=PTS-STARTPTS'
A='aresample=44100,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS'
clip() { echo "[$1:a]$A,afade=t=in:d=0.02,afade=t=out:st=$(echo "$2 - 0.03" | bc):d=0.03[a$1];"; }

"$FF" -hide_banner -loglevel error -y \
  -ss 38.0 -t 2.0 -i "$CLUB" \
  -ss 15.0 -t 2.6 -i "$CLUB" \
  -ss 24.0 -t 4.8 -i "$CLUB" \
  -ss 31.0 -t 6.0 -i "$CLUB" \
  -ss 42.0 -t 2.6 -i "$CLUB" \
  -ss 26.0 -t 2.8 -i "$BRAND" \
  -ss 53.0 -t 3.0 -i "$BRAND2" \
  -ss 8.0  -t 4.8 -i "$FLYER" \
  -ss 44.6 -t 10.6 -i "$CLUB" \
  -filter_complex "\
[0:v]$V[v0];[1:v]$V[v1];[2:v]$V[v2];[3:v]$V[v3];[4:v]$V[v4];[5:v]$V[v5];[6:v]$V[v6];[7:v]$V[v7];\
[v0][v1][v2][v3][v4][v5][v6][v7]concat=n=8:v=1:a=0,fade=t=out:st=28.0:d=0.6[v];\
$(clip 0 2.0)$(clip 1 2.6)$(clip 2 4.8)$(clip 3 6.0)$(clip 4 2.6)\
[8:a]$A,afade=t=out:st=9.0:d=1.6[a8];\
[a0][a1][a2][a3][a4][a8]concat=n=6:v=0:a=1[a]" \
  -map '[v]' -map '[a]' -t 28.6 \
  -c:v libx264 -preset slow -crf 24 -maxrate 2000k -bufsize 4000k -profile:v high -level 4.0 -pix_fmt yuv420p -g 60 \
  -c:a aac -b:a 128k -ar 44100 -ac 2 -movflags +faststart "$OUT"

ls -la "$OUT"
