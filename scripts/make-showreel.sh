#!/bin/sh
# Showreel 9:16 SEMENTARA: montase foto kurasi + groove 128 BPM (potongan tepat di ketukan, 24 fps = 45 frame/bar).
# Ganti dengan recap CapCut asli 80proof.ultra cukup dengan menimpa public/assets/video/showreel-80proof.mp4
# (dan poster showreel-poster.webp). Tidak perlu ubah kode.
set -e
FF="${FFMPEG:-/Users/lexyth/.local/bin/ffmpeg}"
SRC="${ASSET_SRC:-/Users/lexyth/Desktop/Laporan PKL/Aset Logo Kunproduction & Foto Brand_Adrian Ali Muthi/05_Foto_Kurasi_Sumber_Terpercaya}"
TMP="${TMPDIR_SHOWREEL:-/tmp/kunpro_boboboyz}"
OUT="public/assets/video"
mkdir -p "$OUT" "$TMP"
node scripts/synth-groove-wav.mjs "$TMP/groove.wav" 15

DUO="$SRC/Pexels_DJ_Duo_Nightclub_Stage.jpg"; RED="$SRC/Pexels_DJ_Booth_Red_Lights_Crowd.jpg"
CDJ="$SRC/Wikimedia_DJ_Console_Pioneer_CDJ.jpg"; TT="$SRC/Wikimedia_DJ_Turntable_Club_Crowd.jpg"
S=1.875
ZP="d=1:s=720x1280:fps=24"
cover() { # idx px py z0 z1 ax ay
  echo "[$1:v]scale=1440:2560:force_original_aspect_ratio=increase,crop=1440:2560:(iw-1440)*$2:(ih-2560)*$3,zoompan=z='$4+($5-$4)*on/44':x='(iw-iw/zoom)*$6':y='(ih-ih/zoom)*$7':$ZP,setsar=1[v$1];"
}
fit() { # idx z0 z1
  echo "[$1:v]split[a$1][b$1];[a$1]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,boxblur=20:2,eq=brightness=-0.2:saturation=1.25[bg$1];[b$1]scale=720:-2[fg$1];[bg$1][fg$1]overlay=(W-w)/2:(H-h)/2,scale=1440:2560,zoompan=z='$2+($3-$2)*on/44':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':$ZP,setsar=1[v$1];"
}
FC="$(cover 0 0.5 0.5 1.0 1.12 0.5 0.45)$(cover 1 0.52 0.5 1.2 1.3 0.45 0.0)$(cover 2 0.5 0.12 1.16 1.02 0.5 0.3)$(fit 3 1.0 1.1)$(cover 4 0.78 0.5 1.2 1.32 0.6 0.0)$(fit 5 1.08 1.0)$(cover 6 0.5 0.72 1.0 1.1 0.5 0.6)$(cover 7 0.42 0.5 1.22 1.3 0.4 0.0)"
FC="$FC[v0][v1][v2][v3][v4][v5][v6][v7]concat=n=8:v=1:a=0,eq=contrast=1.07:saturation=1.12,colorbalance=rs=0.02:gs=-0.03:bs=0.06,vignette=PI/5[base];"
FC="$FC[8:v]format=rgba,fade=t=in:st=0.12:d=0.25:alpha=1,fade=t=out:st=1.62:d=0.22:alpha=1[oa];"
FC="$FC[9:v]format=rgba,fade=t=in:st=11.35:d=0.25:alpha=1,fade=t=out:st=12.9:d=0.2:alpha=1[ob];"
FC="$FC[10:v]format=rgba,fade=t=in:st=13.2:d=0.3:alpha=1[oc];"
FC="$FC[base][oa]overlay[t1];[t1][ob]overlay[t2];[t2][oc]overlay,fade=t=out:st=14.45:d=0.55,format=yuv420p[v]"

"$FF" -hide_banner -loglevel error -y \
  -loop 1 -framerate 24 -t $S -i "$RED" \
  -loop 1 -framerate 24 -t $S -i "$DUO" \
  -loop 1 -framerate 24 -t $S -i "$RED" \
  -loop 1 -framerate 24 -t $S -i "$CDJ" \
  -loop 1 -framerate 24 -t $S -i "$DUO" \
  -loop 1 -framerate 24 -t $S -i "$TT" \
  -loop 1 -framerate 24 -t $S -i "$RED" \
  -loop 1 -framerate 24 -t $S -i "$DUO" \
  -loop 1 -framerate 24 -t 15 -i scripts/showreel/overlay-a.png \
  -loop 1 -framerate 24 -t 15 -i scripts/showreel/overlay-b.png \
  -loop 1 -framerate 24 -t 15 -i scripts/showreel/overlay-c.png \
  -i "$TMP/groove.wav" \
  -filter_complex "$FC" -map "[v]" -map 11:a \
  -c:v libx264 -profile:v high -preset slow -crf 24 -pix_fmt yuv420p -movflags +faststart \
  -c:a aac -b:a 128k -shortest "$OUT/showreel-80proof.mp4"

"$FF" -hide_banner -loglevel error -y -ss 0.9 -i "$OUT/showreel-80proof.mp4" -frames:v 1 -c:v libwebp -quality 78 "$OUT/showreel-poster.webp"
ls -la "$OUT"
