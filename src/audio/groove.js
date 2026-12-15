// Groove klub 128 BPM yang disintesis langsung dengan Web Audio API
// (kick, clap, hi-hat, bass offbeat, pad Am–F–G–Am dengan sidechain) + AnalyserNode live.
const BPM = 128;
const SIXTEENTH = 60 / BPM / 4;
const BASS = [55, 43.65, 49, 55]; // A1, F1, G1, A1
const CHORDS = [
  [220, 261.63, 329.63, 392],
  [174.61, 220, 261.63, 329.63],
  [196, 246.94, 293.66, 392],
  [220, 261.63, 329.63, 440],
];

export class Groove {
  constructor() {
    this.ctx = null;
    this.playing = false;
    this.listeners = new Set();
    this.kicks = [];
    this.levels = { bass: 0, mid: 0, high: 0, level: 0, kick: 0, bands: new Float32Array(48) };
    this._smooth = new Float32Array(48);
  }

  get supported() {
    return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit() { this.listeners.forEach((fn) => fn(this.playing)); }

  _init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4;
    comp.attack.value = 0.004; comp.release.value = 0.2;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.7;
    this.freq = new Uint8Array(this.analyser.frequencyBinCount);

    this.bus = ctx.createGain();
    this.bus.connect(comp);
    comp.connect(this.master);
    this.master.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // Pad bus dengan sidechain ducking
    this.padBus = ctx.createGain();
    this.padBus.gain.value = 0.9;
    const padLP = ctx.createBiquadFilter();
    padLP.type = 'lowpass'; padLP.frequency.value = 1500; padLP.Q.value = 0.6;
    this.padBus.connect(padLP); padLP.connect(this.bus);

    // Delay ber-feedback untuk clap
    this.delay = ctx.createDelay(1);
    this.delay.delayTime.value = SIXTEENTH * 3;
    const fb = ctx.createGain(); fb.gain.value = 0.26;
    const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2800;
    const send = ctx.createGain(); send.gain.value = 0.32;
    this.delay.connect(dlp); dlp.connect(fb); fb.connect(this.delay); dlp.connect(send); send.connect(this.bus);

    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }

  async start() {
    if (!this.supported || this.playing) return;
    if (!this.ctx) this._init();
    const ctx = this.ctx;
    if (ctx.state !== 'running') await ctx.resume();
    const now = ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0.6, now + 0.35);
    this.step = 0;
    this.nextTime = now + 0.06;
    this.kicks.length = 0;
    this.playing = true;
    this._tick();
    this._timer = setInterval(() => this._tick(), 25);
    this._emit();
  }

  stop() {
    if (!this.playing) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0, now + 0.3);
    clearInterval(this._timer);
    this.playing = false;
    this._emit();
    setTimeout(() => { if (!this.playing && ctx.state === 'running') ctx.suspend(); }, 450);
  }

  toggle() { return this.playing ? this.stop() : this.start(); }

  _tick() {
    const ctx = this.ctx;
    while (this.nextTime < ctx.currentTime + 0.12) {
      this._step(this.step, this.nextTime);
      this.nextTime += SIXTEENTH;
      this.step = (this.step + 1) % 128;
    }
  }

  _step(s, t) {
    const i = s % 16;
    const bar = Math.floor(s / 16);
    if (i % 4 === 0) { this._kick(t); this._duck(t); this.kicks.push(t); if (this.kicks.length > 8) this.kicks.shift(); }
    if (i === 4 || i === 12) this._clap(t);
    if (i % 4 === 2) this._hat(t, i === 14 && bar % 2 === 1 ? 0.2 : 0.055, 0.3);
    if (i % 4 === 3 || i % 4 === 1) this._hat(t, 0.022, 0.1);
    if (i % 4 === 2) this._bass(t, BASS[bar % 4] * (i === 14 ? 2 : 1));
    if (i === 0) this._pad(t, CHORDS[bar % 4]);
  }

  _env(g, t, peak, decay, attack = 0.003) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  }

  _kick(t) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(47, t + 0.11);
    this._env(g, t, 1.0, 0.42, 0.002);
    o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 0.45);
  }

  _noise(t, dur) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.start(t, Math.random() * 0.5, dur);
    return src;
  }

  _clap(t) {
    const ctx = this.ctx;
    const src = this._noise(t, 0.3);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1450; bp.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    [0, 0.011, 0.022].forEach((o, k) => {
      g.gain.setValueAtTime(0.55 - k * 0.08, t + o);
      g.gain.exponentialRampToValueAtTime(0.06, t + o + 0.009);
    });
    g.gain.setValueAtTime(0.42, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    src.connect(bp); bp.connect(g); g.connect(this.bus); g.connect(this.delay);
  }

  _hat(t, decay, level) {
    const ctx = this.ctx;
    const src = this._noise(t, decay + 0.02);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7600;
    const g = ctx.createGain();
    this._env(g, t, level, decay, 0.001);
    src.connect(hp); hp.connect(g); g.connect(this.bus);
  }

  _bass(t, f) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = f * 0.5;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 7;
    lp.frequency.setValueAtTime(950, t); lp.frequency.exponentialRampToValueAtTime(240, t + 0.16);
    const g = ctx.createGain();
    this._env(g, t, 0.42, 0.21, 0.004);
    const g2 = ctx.createGain(); g2.gain.value = 0.35;
    o.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(this.bus);
    o.start(t); o2.start(t); o.stop(t + 0.24); o2.stop(t + 0.24);
  }

  _pad(t, notes) {
    const ctx = this.ctx;
    const dur = SIXTEENTH * 16;
    notes.forEach((f) => {
      [1.004, 0.996].forEach((det) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * det;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.018, t + 0.08);
        g.gain.setValueAtTime(0.018, t + dur - 0.12);
        g.gain.linearRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(this.padBus); o.start(t); o.stop(t + dur + 0.02);
      });
    });
  }

  _duck(t) {
    const g = this.padBus.gain;
    g.setValueAtTime(0.22, t);
    g.linearRampToValueAtTime(0.9, t + 0.24);
  }

  /** Dipanggil tiap frame. Menghasilkan level halus (0..1) untuk visual. */
  update(dt = 1 / 60) {
    const L = this.levels;
    const bands = L.bands;
    if (this.playing && this.analyser) {
      this.analyser.getByteFrequencyData(this.freq);
      const f = this.freq;
      const n = f.length; // 128
      let bass = 0, mid = 0, high = 0, all = 0;
      for (let i = 1; i < 5; i++) bass += f[i];
      for (let i = 6; i < 28; i++) mid += f[i];
      for (let i = 30; i < 90; i++) high += f[i];
      for (let i = 0; i < 96; i++) all += f[i];
      L.bass = bass / (4 * 255); L.mid = mid / (22 * 255); L.high = high / (60 * 255); L.level = all / (96 * 255);
      // 48 band log-spaced
      for (let b = 0; b < 48; b++) {
        const a = Math.floor(Math.pow(b / 48, 1.7) * 92) + 1;
        const e = Math.max(a + 1, Math.floor(Math.pow((b + 1) / 48, 1.7) * 92) + 1);
        let s = 0;
        for (let i = a; i < e && i < n; i++) s = Math.max(s, f[i]);
        const v = Math.pow(s / 255, 1.35) * (0.85 + b / 90);
        const cur = this._smooth[b];
        this._smooth[b] = v > cur ? cur + (v - cur) * Math.min(1, dt * 28) : cur + (v - cur) * Math.min(1, dt * 7);
        bands[b] = this._smooth[b];
      }
      // Envelope kick sinkron dengan jadwal (halus, ~2.1 Hz, tanpa strobo)
      const now = this.ctx.currentTime;
      let last = -10;
      for (const k of this.kicks) if (k <= now) last = k;
      L.kick = Math.exp(-(now - last) * 7.5);
    } else {
      for (let b = 0; b < 48; b++) { this._smooth[b] *= Math.max(0, 1 - dt * 4); bands[b] = this._smooth[b]; }
      L.bass *= 0.9; L.mid *= 0.9; L.high *= 0.9; L.level *= 0.9; L.kick *= 0.88;
    }
    return L;
  }
}
