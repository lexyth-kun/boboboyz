import './styles/main.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { Groove } from './audio/groove.js';
import { motion, initMotionToggle } from './ui/motion.js';
import { initBooking } from './ui/booking.js';
import { initShowreel } from './ui/showreel.js';
import { initGallery } from './ui/gallery.js';

gsap.registerPlugin(ScrollTrigger);
const root = document.documentElement;
root.classList.add('js');

const isMobile = window.matchMedia('(max-width: 760px)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const groove = new Groove();
let stage = null;

/* ---------- Smooth scroll (Lenis) + ScrollTrigger ---------- */
let lenis = null;
if (!motion.reduced) {
  lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

function scrollTo(target, done) {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!el) return;
  const isTop = el.id === 'top';
  if (lenis) {
    lenis.scrollTo(isTop ? 0 : el, { offset: isTop ? 0 : -8, duration: 1.8, onComplete: () => done && done() });
  } else {
    if (isTop) window.scrollTo(0, 0); else el.scrollIntoView();
    if (done) done();
  }
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const href = a.getAttribute('href');
  if (href.length < 2) return;
  const el = document.querySelector(href);
  if (!el) return;
  e.preventDefault();
  scrollTo(el, () => {
    if (href === '#booking') document.querySelector('#f-date')?.focus({ preventScroll: true });
  });
});

/* ---------- Groove (Web Audio) ---------- */
const grooveBtns = [...document.querySelectorAll('[data-groove]')];
const eqIcons = [...document.querySelectorAll('.eq-icon')];
function syncGroove(playing) {
  grooveBtns.forEach((b) => {
    b.setAttribute('aria-pressed', String(playing));
    b.querySelectorAll('[data-groove-label]').forEach((l) => { l.textContent = playing ? 'Jeda Groove' : 'Putar Groove'; });
    if (b.classList.contains('icon-btn')) b.setAttribute('aria-label', playing ? 'Jeda groove' : 'Putar groove 128 BPM');
  });
}
if (groove.supported) {
  grooveBtns.forEach((b) => b.addEventListener('click', () => groove.toggle()));
  groove.on(syncGroove);
} else {
  grooveBtns.forEach((b) => { b.hidden = true; });
}
document.addEventListener('visibilitychange', () => { if (document.hidden && groove.playing) groove.stop(); });

/* ---------- Ticker global: audio → UI & panggung 3D ---------- */
let eqActive = false;
gsap.ticker.add((time, deltaMs) => {
  const dt = Math.min(0.05, deltaMs / 1000);
  const L = groove.update(dt);
  if (groove.playing && motion.enabled) {
    const b = L.bands;
    // bar 1 mengikuti envelope kick (≈2,1 Hz, halus); band sub-bass sendiri hampir selalu penuh
    const vals = [0.22 + L.kick * 0.78, b[9] * 1.05, b[18] * 1.25, b[30] * 1.6];
    eqIcons.forEach((icon) => vals.forEach((v, i) => icon.style.setProperty(`--l${i}`, Math.min(1, v).toFixed(3))));
    eqActive = true;
  } else if (eqActive) {
    eqIcons.forEach((icon) => [0, 1, 2, 3].forEach((i) => icon.style.removeProperty(`--l${i}`)));
    eqActive = false;
  }
  if (stage) stage.tick(dt);
});

/* ---------- Hero: intro & keluar saat scroll ---------- */
document.querySelectorAll('[data-hero-line]').forEach((l) => { l.innerHTML = `<span>${l.innerHTML}</span>`; });
if (!motion.reduced) {
  gsap.timeline({ delay: 0.1 })
    .from('[data-hero-line] > span', { yPercent: 115, duration: 1.25, ease: 'expo.out', stagger: 0.09 })
    .from('[data-hero-item]', { y: 26, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.07 }, 0.3)
    .from('.nav', { opacity: 0, duration: 0.8, ease: 'power2.out' }, 0.15);

  gsap.to('.hero__inner', { yPercent: -10, autoAlpha: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom 20%', scrub: true } });
  gsap.to('.hero__scrollhint, .hero__side', { autoAlpha: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: '25% top', scrub: true } });

  // Kartu babak: masuk, tahan, keluar mengikuti scroll
  document.querySelectorAll('.act').forEach((act) => {
    const card = act.querySelector('.act__card');
    gsap.timeline({ scrollTrigger: { trigger: act, start: 'top bottom', end: 'bottom top', scrub: true } })
      .fromTo(card, { autoAlpha: 0, y: 80 }, { autoAlpha: 1, y: 0, ease: 'power2.out', duration: 0.28 })
      .to(card, { autoAlpha: 1, duration: 0.42 })
      .to(card, { autoAlpha: 0, y: -60, ease: 'power2.in', duration: 0.3 });
  });

  // Reveal konten
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 90%',
    once: true,
    onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 1.05, ease: 'expo.out', stagger: 0.07, overwrite: true }),
  });
}

/* ---------- HUD bab & visibilitas panggung ---------- */
const hudItems = [...document.querySelectorAll('[data-hud-item]')];
const hudBar = document.querySelector('[data-hud-bar]');
let lastP = -1, lastAct = -1, inStory = false;
function onProgress(p, act) {
  const s = p > 0.09;
  if (s !== inStory) { inStory = s; root.classList.toggle('in-story', s); }
  if (Math.abs(p - lastP) > 0.002) { hudBar.style.transform = `scaleX(${p.toFixed(3)})`; lastP = p; }
  if (act !== lastAct) { hudItems.forEach((li, i) => li.classList.toggle('is-active', i + 1 === act)); lastAct = act; }
}
ScrollTrigger.create({
  trigger: '.content', start: 'top 65%',
  onEnter: () => root.classList.add('past-stage'),
  onLeaveBack: () => root.classList.remove('past-stage'),
});

/* ---------- Kartu profil: tilt halus ---------- */
if (finePointer) {
  document.querySelectorAll('[data-tilt]').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      if (!motion.enabled) return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `perspective(900px) rotateY(${(x * 9).toFixed(2)}deg) rotateX(${(-y * 9).toFixed(2)}deg)`;
    });
    card.addEventListener('pointerleave', () => { card.style.transform = ''; });
  });
}

/* ---------- Modul UI ---------- */
initMotionToggle();
initBooking({ scrollTo });
initShowreel({ groove });
initGallery({ lenis });

/* ---------- Panggung 3D (chunk terpisah) ---------- */
function webglOk() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

async function initStage() {
  const canvas = document.getElementById('stage');
  if (!webglOk()) { root.classList.add('no-webgl'); return; }
  try {
    const { createStage } = await import('./three/stage.js');
    stage = await createStage({
      canvas,
      groove,
      motion,
      onProgress,
      scrollEl: document.querySelector('[data-stage-scroll]'),
      storyEl: document.querySelector('.story'),
      acts: [...document.querySelectorAll('[data-act]')],
      isMobile,
      reduced: motion.reduced,
    });
    ScrollTrigger.create({
      trigger: '[data-stage-scroll]', start: 'top bottom', end: 'bottom top',
      onToggle: (self) => stage.setVisible(self.isActive),
    });
    root.classList.add('stage-ready');
    ScrollTrigger.refresh();
  } catch (err) {
    console.warn('[stage] WebGL tidak tersedia, memakai latar statis.', err);
    root.classList.add('no-webgl');
  }
}
initStage();

const refresh = () => ScrollTrigger.refresh();
window.addEventListener('load', refresh);
document.fonts?.ready.then(refresh);
