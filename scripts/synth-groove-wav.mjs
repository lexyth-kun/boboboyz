// Render groove 128 BPM (kick, clap, hat, bass, pad) ke WAV 16-bit stereo.
// Dipakai untuk audio showreel sementara.  node scripts/synth-groove-wav.mjs out.wav [detik]
import { writeFileSync } from 'node:fs';

const out = process.argv[2] || 'groove.wav';
const SR = 44100;
const BPM = 128;
const beat = 60 / BPM;
const seconds = Number(process.argv[3] || beat * 32);
const N = Math.round(seconds * SR);
const L = new Float32Array(N);
const R = new Float32Array(N);

let seed = 1337;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

// RBJ biquad
function biquad(type, f, q) {
  const w = (2 * Math.PI * f) / SR, c = Math.cos(w), s = Math.sin(w), a = s / (2 * q);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; }
  else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; }
  else { b0 = a; b1 = 0; b2 = -a; } // bandpass
  a0 = 1 + a; a1 = -2 * c; a2 = 1 - a;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => {
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y; return y;
  };
}

const add = (start, len, fn, pan = 0, gain = 1) => {
  const s0 = Math.round(start * SR);
  const gl = gain * Math.min(1, 1 - pan), gr = gain * Math.min(1, 1 + pan);
  for (let i = 0; i < len * SR && s0 + i < N; i++) {
    const v = fn(i / SR);
    L[s0 + i] += v * gl; R[s0 + i] += v * gr;
  }
};

const totalBeats = Math.floor(seconds / beat);
const kickTimes = [];
for (let b = 0; b < totalBeats; b++) {
  const t = b * beat;
  kickTimes.push(t);
  // Kick: sine dengan sapuan pitch
  let ph = 0;
  add(t, 0.42, (x) => {
    const f = 46 + 120 * Math.exp(-x * 32);
    ph += (2 * Math.PI * f) / SR;
    return Math.sin(ph) * Math.exp(-x * 6.5) * 0.95 + (x < 0.004 ? rnd() * 0.25 : 0);
  });
  // Clap di ketukan 2 & 4
  if (b % 2 === 1) {
    const bp = biquad('bp', 1500, 0.9);
    add(t, 0.3, (x) => {
      const env = Math.exp(-x * 20) + (x > 0.011 ? Math.exp(-(x - 0.011) * 26) * 0.6 : 0) + (x > 0.023 ? Math.exp(-(x - 0.023) * 16) * 0.5 : 0);
      return bp(rnd()) * env * 0.9;
    }, 0, 0.55);
  }
  // Hi-hat offbeat
  const hp = biquad('hp', 8000, 0.7);
  add(t + beat / 2, 0.08, (x) => hp(rnd()) * Math.exp(-x * 55), 0.25, 0.32);
  const hp2 = biquad('hp', 9500, 0.7);
  add(t + beat / 4 * 3, 0.03, (x) => hp2(rnd()) * Math.exp(-x * 120), -0.25, 0.12);
  // Bass offbeat (A minor)
  const notes = [55, 55, 65.41, 49];
  const fb = notes[Math.floor(b / 4) % 4];
  const lp = biquad('lp', 420, 1.4);
  let bph = 0;
  add(t + beat / 2, beat * 0.45, (x) => {
    bph += fb / SR; const saw = 2 * (bph % 1) - 1;
    return lp(saw) * Math.min(1, x * 300) * Math.exp(-x * 5);
  }, 0, 0.5);
}
// Pad Am7 lembut dengan sidechain
const chords = [[220, 261.63, 329.63, 392], [174.61, 220, 261.63, 329.63], [196, 246.94, 293.66, 392], [220, 261.63, 329.63, 392]];
for (let bar = 0; bar < totalBeats / 4; bar++) {
  const ch = chords[bar % 4];
  const lp = biquad('lp', 1400, 0.7);
  const lp2 = biquad('lp', 1400, 0.7);
  const phases = ch.map(() => [Math.random(), Math.random()]);
  const t0 = bar * 4 * beat;
  const s0 = Math.round(t0 * SR);
  const len = Math.round(4 * beat * SR);
  for (let i = 0; i < len && s0 + i < N; i++) {
    let l = 0, r = 0;
    ch.forEach((f, k) => {
      phases[k][0] += (f * 1.003) / SR; phases[k][1] += (f * 0.997) / SR;
      l += 2 * (phases[k][0] % 1) - 1; r += 2 * (phases[k][1] % 1) - 1;
    });
    const tb = ((i / SR) % beat) / beat;
    const duck = 0.25 + 0.75 * Math.min(1, tb * 2.2);
    const env = Math.min(1, i / (SR * 0.08));
    L[s0 + i] += lp(l) * 0.05 * duck * env; R[s0 + i] += lp2(r) * 0.05 * duck * env;
  }
}

// Master: soft clip + fade out
const fadeLen = 0.6 * SR;
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVE', 8);
buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  const f = i > N - fadeLen ? (N - i) / fadeLen : 1;
  const l = Math.tanh(L[i] * 0.9) * 0.85 * f, r = Math.tanh(R[i] * 0.9) * 0.85 * f;
  buf.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(r * 32767), 46 + i * 4);
}
writeFileSync(out, buf);
console.log(`wrote ${out} ${seconds.toFixed(2)}s @ ${BPM} BPM`);
