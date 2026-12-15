import * as THREE from 'three';

const DISPLAY = '"Syne Variable", "Syne", "Arial Black", sans-serif';
const SANS = '"Space Grotesk Variable", "Space Grotesk", system-ui, sans-serif';

export async function ensureFonts() {
  if (!document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load(`800 120px ${DISPLAY}`),
      document.fonts.load(`600 40px ${SANS}`),
    ]);
  } catch { /* fallback font tetap jalan */ }
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function tex(c, { srgb = true, repeat = false, mips = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = THREE.RepeatWrapping;
  if (!mips) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  t.anisotropy = 4;
  return t;
}

/** Label tengah vinyl (berputar bersama piringan). */
export function makeLabelTexture() {
  const S = 1024, c = canvas(S, S), g = c.getContext('2d');
  const cx = S / 2;
  const grd = g.createRadialGradient(cx * 0.8, cx * 0.7, 20, cx, cx, cx);
  grd.addColorStop(0, '#f472b6'); grd.addColorStop(0.55, '#c026d3'); grd.addColorStop(1, '#5b21b6');
  g.fillStyle = grd; g.beginPath(); g.arc(cx, cx, cx, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.18)';
  for (let r = 0.9; r > 0.6; r -= 0.045) { g.lineWidth = 2; g.beginPath(); g.arc(cx, cx, cx * r, 0, Math.PI * 2); g.stroke(); }
  // teks melingkar
  const ring = '50% DJ • 50% GIMMICK • 100% BOBOBOYZ • ';
  g.fillStyle = '#fff'; g.font = `600 46px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const R = cx * 0.83;
  const chars = ring.split('');
  const step = (Math.PI * 2) / chars.length;
  chars.forEach((ch, i) => {
    const a = i * step - Math.PI / 2;
    g.save(); g.translate(cx + Math.cos(a) * R, cx + Math.sin(a) * R); g.rotate(a + Math.PI / 2); g.fillText(ch, 0, 0); g.restore();
  });
  g.fillStyle = '#fff'; g.font = `800 132px ${DISPLAY}`;
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 12;
  g.fillText('BOBO', cx, cx - 150);
  g.fillText('BOYZ', cx, cx + 150);
  g.shadowBlur = 0;
  g.font = `600 38px ${SANS}`; g.fillStyle = 'rgba(255,255,255,.85)';
  g.fillText('SIDE A · 128 BPM', cx, cx + 262);
  // lubang spindle + marker posisi
  g.fillStyle = '#0b0718'; g.beginPath(); g.arc(cx, cx, 30, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#22d3ee'; g.beginPath(); g.arc(cx, cx - cx * 0.93, 16, 0, Math.PI * 2); g.fill();
  return tex(c);
}

/** Teks untuk LED wall: satu baris yang bisa di-loop (wrapS repeat). */
export function makeLedRowTexture(text, { h = 256, weight = 800, font = DISPLAY, pad = 0.82 } = {}) {
  const probe = canvas(8, 8).getContext('2d');
  const size = Math.round(h * pad);
  probe.font = `${weight} ${size}px ${font}`;
  const w = Math.ceil(probe.measureText(text).width);
  const W = Math.min(8192, Math.max(512, w));
  const c = canvas(W, h), g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, h);
  g.fillStyle = '#fff'; g.font = `${weight} ${size}px ${font}`;
  g.textBaseline = 'middle'; g.textAlign = 'left';
  g.save(); g.scale(W / w, 1); g.fillText(text, 0, h * 0.53); g.restore();
  const t = tex(c, { srgb: false, repeat: true, mips: false });
  t.userData = { aspect: w / h };
  return t;
}

/** Bayangan kontak lembut (persegi blur). */
export function makeShadowTexture() {
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  g.filter = 'blur(18px)';
  g.fillStyle = '#000';
  g.fillRect(40, 40, S - 80, S - 80);
  const t = tex(c, { srgb: false });
  return t;
}

/** Layar deck dinamis: waveform bergulir, BPM, timecode. */
export class DeckScreen {
  constructor(label = 'DECK A') {
    this.label = label;
    this.c = canvas(1024, 288);
    this.g = this.c.getContext('2d');
    this.texture = tex(this.c);
    // waveform semu yang deterministik (ketukan + envelope bagian lagu)
    const N = 4096;
    this.wave = new Float32Array(N);
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < N; i++) {
      const beat = (i % 32) / 32;
      const section = 0.55 + 0.45 * Math.sin((i / N) * Math.PI * 6) ** 2;
      const kick = Math.exp(-beat * 9);
      this.wave[i] = Math.min(1, (0.25 + 0.75 * kick) * section * (0.75 + rnd() * 0.35));
    }
    this._acc = 1;
  }

  draw(time, playing, dt) {
    this._acc += dt;
    if (this._acc < 1 / 30) return;
    this._acc = 0;
    const { g, c, wave } = this;
    const W = c.width, H = c.height;
    g.fillStyle = '#05030b'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(147,51,234,.55)'; g.lineWidth = 3; g.strokeRect(6, 6, W - 12, H - 12);
    g.font = `600 30px ${SANS}`; g.textBaseline = 'middle';
    g.fillStyle = '#22d3ee'; g.textAlign = 'left'; g.fillText(this.label, 26, 36);
    g.fillStyle = '#f6f3ff'; g.fillText('BOBOBOYZ — GROOVE 128', 190, 36);
    g.textAlign = 'right'; g.fillStyle = '#f472b6'; g.fillText(playing ? '● LIVE' : 'READY', W - 26, 36);
    // waveform
    const mid = 142, amp = 64, cols = 240, colW = (W - 52) / cols;
    const head = Math.floor(time * 34.13) % wave.length; // 128 BPM → 32 sampel per ketukan
    for (let x = 0; x < cols; x++) {
      const idx = (head + x - cols / 2 + wave.length) % wave.length;
      const v = wave[idx];
      const past = x < cols / 2;
      g.fillStyle = past ? 'rgba(109,40,217,.75)' : x % 2 ? '#22d3ee' : '#c084fc';
      const h = v * amp;
      g.fillRect(26 + x * colW, mid - h, Math.max(1, colW - 1), h * 2);
    }
    g.fillStyle = '#fff'; g.fillRect(W / 2 - 1.5, mid - amp - 10, 3, amp * 2 + 20);
    // timecode & BPM
    const t = Math.max(0, 222 - (time % 222));
    const m = Math.floor(t / 60), sec = Math.floor(t % 60), ds = Math.floor((t * 10) % 10);
    g.textAlign = 'left'; g.fillStyle = '#f6f3ff'; g.font = `700 44px ${SANS}`;
    g.fillText(`-${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${ds}`, 26, 246);
    g.textAlign = 'right'; g.fillStyle = '#22d3ee'; g.font = `700 44px ${SANS}`;
    g.fillText('128.00', W - 120, 246);
    g.font = `600 24px ${SANS}`; g.fillStyle = '#a9a1c4'; g.fillText('BPM', W - 26, 250);
    this.texture.needsUpdate = true;
  }
}
