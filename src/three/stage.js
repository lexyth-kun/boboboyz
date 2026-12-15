import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createBooth } from './booth.js';
import {
  BEAM_COUNT, createBeamUniforms, createLedMaterial, createBeamMaterial, createHaze, createParticles, createFloorSpotMaterial,
} from './fx.js';
import { ensureFonts, makeLabelTexture, makeLedRowTexture, makeShadowTexture } from './textures.js';
import { loadStageModels } from '../modelLoader.js';

const TAU = Math.PI * 2;
const RPM = 33.333;

/* Kamera: 4 keyframe (hero → 01 Deck → 02 Booth → 03 Lantai Dansa).
   frame = posisi target di layar (0..1) agar objek 3D tidak menabrak kartu teks. */
const KEYS = [
  { pos: [4.15, 3.35, 6.3], tgt: [1.7, 0.25, 0.05], w: 4.6, frame: [0.69, 0.55], mframe: [0.5, 0.27] },
  { pos: [2.3, 5.05, 2.05], tgt: [1.96, 0.26, 0.36], w: 3.4, frame: [0.68, 0.5], mframe: [0.5, 0.3] },
  { pos: [-6.5, 1.15, 4.6], tgt: [0.35, 0.35, -0.35], w: 7.4, frame: [0.36, 0.5], mframe: [0.5, 0.31] },
  { pos: [1.0, -2.8, 10.9], tgt: [0.0, 1.25, -1.2], w: 11.5, frame: [0.62, 0.45], mframe: [0.5, 0.29] },
];

function smoother(t) { t = Math.min(1, Math.max(0, t)); return t * t * t * (t * (t * 6 - 15) + 10); }
function seeded(seed = 11) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

function buildEnvironment(renderer) {
  const env = new THREE.Scene();
  const box = new THREE.Mesh(new THREE.BoxGeometry(30, 30, 30), new THREE.MeshBasicMaterial({ color: '#06030d', side: THREE.BackSide }));
  env.add(box);
  const panel = (color, k, w, h, pos, rot) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); if (rot) m.rotation.set(...rot);
    env.add(m);
  };
  panel('#d9c8ff', 2.2, 12, 4, [0, 14, 2], [Math.PI / 2, 0, 0]); // softbox atas
  panel('#EC4899', 5, 1.2, 18, [-14, 3, 0], [0, Math.PI / 2, 0]); // strip magenta kiri
  panel('#06B6D4', 5, 1.2, 18, [14, 3, 0], [0, -Math.PI / 2, 0]); // strip cyan kanan
  panel('#9333EA', 3, 22, 5, [0, 3, -14], null); // pantulan LED wall
  panel('#6D28D9', 1.2, 22, 22, [0, -14, 0], [-Math.PI / 2, 0, 0]); // lantai ungu
  panel('#ffffff', 3, 5, 1, [6, 9, 10], [Math.PI / 3, 0, 0]); // kicker putih
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.035).texture;
  pmrem.dispose();
  return tex;
}

export async function createStage({ canvas, groove, motion, onProgress, scrollEl, storyEl, acts, isMobile, reduced }) {
  await ensureFonts();

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const maxDpr = isMobile ? 1.6 : 1.75;
  let dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  renderer.setPixelRatio(dpr);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0B0718');
  scene.fog = new THREE.FogExp2('#0B0718', 0.026);
  scene.environment = buildEnvironment(renderer);
  scene.environmentIntensity = 0.85;

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 140);

  // Cahaya
  scene.add(new THREE.HemisphereLight('#6d28d9', '#0b0718', 0.55));
  const key = new THREE.DirectionalLight('#f3e8ff', 1.3); key.position.set(4, 9, 7); scene.add(key);
  const rimM = new THREE.DirectionalLight('#EC4899', 2.4); rimM.position.set(-7, 6, -5); scene.add(rimM);
  const rimC = new THREE.DirectionalLight('#06B6D4', 2.2); rimC.position.set(8, 5.5, -4); scene.add(rimC);
  const pointM = new THREE.PointLight('#EC4899', 3.2, 7, 2); pointM.position.set(2.9, 1.5, 1.6); scene.add(pointM);
  const pointC = new THREE.PointLight('#06B6D4', 4, 7, 2); pointC.position.set(-0.6, 1.4, 1.9); scene.add(pointC);

  // Booth
  const labelTex = makeLabelTexture();
  const shadowTex = makeShadowTexture();
  const booth = createBooth({ env: scene.environment, labelTex, shadowTex });
  scene.add(booth.root);

  // LED wall kinetik (2 baris)
  const rowA = makeLedRowTexture('BOBOBOYZ • ');
  const rowB = makeLedRowTexture('50% DJ • 50% GIMMICK • 100% BOBOBOYZ • ');
  const wallW = 30, wallH = 7.2;
  const ledMat = createLedMaterial({ rowA, rowB, cells: [Math.round(wallW / 0.068), Math.round(wallH / 0.068)], split: 0.3, aspect: wallW / wallH, colors: ['#7c3aed', '#EC4899', '#06B6D4'], bright: 1.15 });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(wallW, wallH), ledMat);
  wall.position.set(0, -0.7 + wallH / 2, -3.0);
  scene.add(wall);
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(60, 24), new THREE.MeshStandardMaterial({ color: '#07040e', roughness: 0.9 }));
  backWall.position.set(0, 4, -3.1);
  scene.add(backWall);

  // Panel LED depan meja
  const frontRow = makeLedRowTexture('BOBOBOYZ • 50% DJ • 50% GIMMICK • ');
  const frontMat = createLedMaterial({ rowA: frontRow, rowB: null, cells: [230, 40], aspect: 7.3 / 1.28, colors: ['#06B6D4', '#9333EA', '#EC4899'], bright: 1.0 });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(7.3, 1.28), frontMat);
  front.position.set(0, -1.62, 1.706);
  scene.add(front);

  // Lantai
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ color: '#0c0917', roughness: 0.52, metalness: 0.4, envMapIntensity: 0.7 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -3.6;
  scene.add(floor);

  // Beam
  const beamU = createBeamUniforms();
  const beamColors = ['#9333EA', '#EC4899', '#06B6D4', '#EC4899', '#9333EA'];
  const beamX = [-6, -3, 0, 3, 6];
  const beams = [];
  const coneGeo = new THREE.ConeGeometry(1, 1, 48, 1, true); coneGeo.translate(0, -0.5, 0);
  const fixGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.5, 24);
  const fixMat = new THREE.MeshStandardMaterial({ color: '#1a1526', metalness: 0.85, roughness: 0.35 });
  const spotGeo = new THREE.PlaneGeometry(1, 1);
  const tanA = beamU.uBeamTan.value;
  for (let i = 0; i < BEAM_COUNT; i++) {
    const col = new THREE.Color(beamColors[i]);
    const mesh = new THREE.Mesh(coneGeo, createBeamMaterial(col.clone().multiplyScalar(1.4)));
    mesh.renderOrder = 4;
    const fixture = new THREE.Mesh(fixGeo, fixMat);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(5) }));
    lens.rotation.x = Math.PI / 2; lens.position.y = -0.26; fixture.add(lens);
    const apex = new THREE.Vector3(beamX[i], 5.3, 1.2);
    fixture.position.copy(apex).add(new THREE.Vector3(0, 0.12, 0));
    const spot = new THREE.Mesh(spotGeo, createFloorSpotMaterial(col.clone().multiplyScalar(1.2)));
    spot.rotation.x = -Math.PI / 2; spot.position.y = -3.585;
    scene.add(mesh, fixture, spot);
    beams.push({ mesh, fixture, spot, apex, col, phase: i * 1.37, x0: beamX[i] * 0.75, dir: new THREE.Vector3(0, -1, 0) });
    beamU.uBeamCol.value[i].set(col.r, col.g, col.b);
  }

  const rand = seeded(29);
  const haze = createHaze(isMobile ? 7 : 12, beamU, rand);
  scene.add(haze);
  const particles = createParticles(isMobile ? 650 : 1500, beamU, rand);
  scene.add(particles);

  // Komposer + bloom
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: isMobile ? 2 : 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.8, 0.55, 0.78);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // GLB opsional ke slot yang sama
  const spinExtra = [];
  loadStageModels(booth.slots, { onSpin: (node) => spinExtra.push(node) }).catch(() => {});

  /* ---------- Ukuran & kamera adaptif ---------- */
  let W = 0, H = 0, aspect = 1, portrait = false;
  let curvePos, curveTgt, frames;
  const tmpV = new THREE.Vector3();

  function rebuildPath() {
    portrait = aspect < 0.9;
    camera.fov = portrait ? 44 : aspect < 1.25 ? 40 : 36;
    camera.updateProjectionMatrix();
    const vt = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const ht = vt * aspect;
    const pts = [], tgs = [];
    frames = [];
    KEYS.forEach((k) => {
      const tgt = new THREE.Vector3(...k.tgt);
      const pos = new THREE.Vector3(...k.pos);
      const dir = pos.clone().sub(tgt);
      const d0 = dir.length();
      // ruang efektif horizontal berkurang bila target digeser ke samping
      const f = portrait ? k.mframe : k.frame;
      const side = portrait ? 1 : 1 - Math.abs(f[0] - 0.5) * 1.1;
      const dNeed = k.w / (2 * ht * Math.max(0.45, side));
      const d = Math.max(d0, dNeed);
      pts.push(tgt.clone().add(dir.setLength(d)));
      tgs.push(tgt);
      frames.push(new THREE.Vector2(f[0], f[1]));
    });
    curvePos = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    curveTgt = new THREE.CatmullRomCurve3(tgs, false, 'centripetal');
  }

  function resize(force = false) {
    const w = window.innerWidth, h = window.innerHeight;
    if (!force && w === W && Math.abs(h - H) < 140) return;
    W = w; H = h; aspect = w / h;
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    bloom.setSize(Math.round(w * dpr * 0.5), Math.round(h * dpr * 0.5));
    camera.aspect = aspect;
    particles.material.uniforms.uPR.value = dpr * (h / 900);
    rebuildPath();
  }
  resize(true);
  const onResize = () => resize(false);
  window.addEventListener('resize', onResize);

  /* ---------- Governor kualitas adaptif (GPU lemah tetap mulus) ---------- */
  const baseDpr = dpr;
  const QUALITY = [
    { s: 1, msaa: isMobile ? 2 : 4 },
    { s: 0.85, msaa: 2 },
    { s: 0.72, msaa: 2 },
    { s: 0.62, msaa: 0 },
  ];
  const qs = { level: 0, t0: 0, last: 0, acc: 0, n: 0, bad: 0, good: 0, warm: 2, prevAvg: 0, locked: false };
  function applyQuality() {
    const q = QUALITY[qs.level];
    dpr = Math.max(0.5, baseDpr * q.s);
    renderer.setPixelRatio(dpr);
    for (const t of [composer.renderTarget1, composer.renderTarget2]) {
      if (t.samples !== q.msaa) { t.samples = q.msaa; t.dispose(); }
    }
    resize(true);
  }
  function governQuality() {
    if (qs.locked) return;
    const now = performance.now();
    if (qs.last) { const ft = now - qs.last; if (ft < 250) { qs.acc += ft; qs.n++; } }
    qs.last = now;
    if (!qs.t0) qs.t0 = now;
    if (now - qs.t0 < 1000 || qs.n < 6) return;
    const avg = qs.acc / qs.n;
    qs.t0 = now; qs.acc = 0; qs.n = 0;
    if (qs.warm > 0) { qs.warm--; return; } // abaikan kompilasi shader & hentakan awal
    if (qs.prevAvg) {
      // turun kualitas tapi frame tidak lebih cepat (mis. rAF dikunci 30 Hz) → kembalikan & kunci
      const helped = avg < qs.prevAvg * 0.88;
      qs.prevAvg = 0;
      if (!helped) { qs.level--; qs.locked = true; applyQuality(); return; }
    }
    if (avg > 22) {
      qs.good = 0;
      if (++qs.bad >= 2 && qs.level < QUALITY.length - 1) { qs.level++; qs.bad = 0; qs.warm = 1; qs.prevAvg = avg; applyQuality(); }
    } else {
      qs.bad = 0;
      if (avg < 12.5 && qs.level > 0 && ++qs.good >= 5) { qs.level--; qs.good = 0; qs.warm = 1; applyQuality(); }
    }
  }

  /* ---------- Scroll → progres kamera (GSAP ScrollTrigger) ---------- */
  const proxy = { p: 0 };
  let pk = [0, 0.33, 0.66, 1];
  function computeKeys() {
    const r = scrollEl.getBoundingClientRect();
    const top = r.top + window.scrollY;
    const total = Math.max(1, scrollEl.offsetHeight - window.innerHeight);
    const centers = acts.map((a) => {
      const ar = a.getBoundingClientRect();
      const c = ar.top + window.scrollY + ar.height / 2 - window.innerHeight / 2;
      return Math.min(1, Math.max(0, (c - top) / total));
    });
    pk = [0, ...centers];
  }
  computeKeys();
  ScrollTrigger.addEventListener('refreshInit', computeKeys);
  ScrollTrigger.addEventListener('refresh', computeKeys);

  gsap.to(proxy, {
    p: 1,
    ease: 'none',
    scrollTrigger: { trigger: scrollEl, start: 'top top', end: 'bottom bottom', scrub: reduced ? true : 0.9 },
  });

  // Animasi slot (deck/mixer) — grup yang sama dipakai model .glb
  const slots = booth.slots;
  const slotTl = gsap.timeline({ scrollTrigger: { trigger: storyEl, start: 'top bottom', end: 'bottom bottom', scrub: reduced ? true : 1 } });
  slotTl
    .to(slots.deckA.position, { y: 0.16, duration: 0.3, ease: 'sine.inOut' }, 0)
    .to(slots.deckA.rotation, { y: -0.05, duration: 0.3, ease: 'sine.inOut' }, 0)
    .to(slots.deckA.position, { y: 0.01, duration: 0.3, ease: 'sine.inOut' }, 0.38)
    .to(slots.deckA.rotation, { y: 0, duration: 0.3, ease: 'sine.inOut' }, 0.38)
    .to(slots.deckB.rotation, { y: 0.04, duration: 0.4, ease: 'sine.inOut' }, 0.3)
    .to(booth.root.rotation, { y: -0.04, duration: 1, ease: 'none' }, 0);

  function mapP(p) {
    for (let k = 0; k < 3; k++) {
      if (p < pk[k + 1]) {
        const local = (p - pk[k]) / Math.max(1e-4, pk[k + 1] - pk[k]);
        return (k + smoother((local - 0.08) / 0.84)) / 3;
      }
    }
    return 1;
  }

  /* ---------- Pointer parallax ---------- */
  const pointer = new THREE.Vector2(), pointerS = new THREE.Vector2();
  const onPointer = (e) => { pointer.set((e.clientX / W) * 2 - 1, (e.clientY / H) * 2 - 1); };
  window.addEventListener('pointermove', onPointer, { passive: true });

  /* ---------- Loop ---------- */
  let time = 0, visible = true, lastAct = -1, beatPhase = 0;
  const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3(), frameV = new THREE.Vector2();
  const right = new THREE.Vector3(), up = new THREE.Vector3();
  const { deckA, deckB, mixer } = booth;
  const eq = deckA.eq;
  const bandsMirror = new Float32Array(eq.count);
  const qTmp = new THREE.Quaternion(), down = new THREE.Vector3(0, -1, 0);
  const CYAN = new THREE.Color('#06B6D4');

  function tick(dt) {
    if (!visible) { qs.last = 0; return; }
    governQuality();
    dt = Math.min(dt, 0.05);
    const moving = motion.enabled;
    const mdt = moving ? dt : 0;
    time += mdt;
    const L = groove.levels;
    const playing = groove.playing && moving;
    const kick = playing ? L.kick : 0;

    // --- kamera
    const u = mapP(proxy.p);
    curvePos.getPoint(u, camPos);
    curveTgt.getPoint(u, camTgt);
    const seg = Math.min(2, Math.floor(u * 3));
    const ft = smoother(u * 3 - seg);
    frameV.copy(frames[seg]).lerp(frames[seg + 1], ft);
    if (moving && !portrait) pointerS.lerp(pointer, 1 - Math.exp(-dt * 3));
    else pointerS.multiplyScalar(0.9);
    camera.position.copy(camPos);
    camera.lookAt(camTgt);
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    const par = 0.32 * (1 - u * 0.6);
    camera.position.addScaledVector(right, pointerS.x * par).addScaledVector(up, -pointerS.y * par * 0.55);
    camera.lookAt(camTgt);
    camera.setViewOffset(W, H, (0.5 - frameV.x) * W, (0.5 - frameV.y) * H, W, H);

    // --- progres & babak untuk HUD
    const act = u < 0.17 ? 0 : Math.min(3, Math.round(u * 3 + 0.001));
    if (onProgress) onProgress(proxy.p, act !== lastAct ? (lastAct = act) : act);

    // --- breakdown berlapis di babak 01
    const e = smoother((u - 0.12) / 0.2) * (1 - smoother((u - 0.4) / 0.2));
    deckA.spinner.position.y = 0.079 + e * 0.34;
    deckA.labelMesh.position.y = 0.0085 + e * 0.24;
    deckA.oled.position.y = 0.0775 + e * 0.13;
    eq.group.position.y = 0.005 + e * 0.05;
    eq.group.scale.setScalar(1 + e * 0.08);

    // --- piringan & OLED
    const spin = (RPM / 60) * TAU * mdt * (playing ? 1 : 0.55);
    deckA.spinner.rotation.y -= spin;
    deckB.spinner.rotation.y -= spin * 0.93;
    spinExtra.forEach((n) => { n.rotation.y -= spin; });
    deckA.oledMat.uniforms.uHead.value = ((-deckA.spinner.rotation.y / TAU) % 1 + 1) % 1;
    deckB.oledMat.uniforms.uHead.value = ((-deckB.spinner.rotation.y / TAU) % 1 + 1) % 1;
    deckA.oledMat.uniforms.uPulse.value = kick;
    deckA.vinylMat.uniforms.uPulse.value = kick;

    // --- EQ melingkar
    const n = eq.count, half = n / 2;
    for (let i = 0; i < n; i++) {
      const b = i < half ? i : n - 1 - i;
      let v;
      if (playing) v = 0.04 + L.bands[Math.min(47, Math.floor((b / half) * 48))] * 0.95;
      else {
        const t = time;
        v = 0.05 + 0.09 * (0.5 + 0.5 * Math.sin(t * 1.25 + b * 0.38)) * (0.55 + 0.45 * Math.sin(t * 0.62 - b * 0.11));
      }
      bandsMirror[i] = v;
      eq.heights[i] = v;
    }
    eq.hAttr.needsUpdate = true;
    eq.mat.uniforms.uPulse.value = kick;
    eq.baseMat.uniforms.uPulse.value = kick + (playing ? L.level : 0.15);

    // --- LED wall & panel depan
    ledMat.uniforms.uTime.value = time;
    ledMat.uniforms.uOffA.value = time * 0.012 + proxy.p * 0.55;
    ledMat.uniforms.uOffB.value = -time * 0.02 - proxy.p * 0.9;
    ledMat.uniforms.uPulse.value = kick * 0.45 + (playing ? L.level * 0.3 : 0);
    frontMat.uniforms.uTime.value = time;
    frontMat.uniforms.uOffA.value = time * 0.03 + proxy.p * 0.6;
    frontMat.uniforms.uPulse.value = kick * 0.5;

    // --- beam sapu pelan (< 0.1 Hz) + spot lantai
    const beamI = 1 + kick * 0.22 + (playing ? L.mid * 0.2 : 0);
    for (let i = 0; i < beams.length; i++) {
      const B = beams[i];
      const tx = B.x0 + Math.sin(time * 0.21 + B.phase) * 2.6;
      const tz = 6.2 + Math.cos(time * 0.16 + B.phase * 1.3) * 2.2;
      tmpV.set(tx, -3.6, tz).sub(B.apex).normalize();
      B.dir.copy(tmpV);
      const len = 14;
      B.mesh.position.copy(B.apex);
      qTmp.setFromUnitVectors(down, B.dir);
      B.mesh.quaternion.copy(qTmp);
      B.mesh.scale.set(len * tanA, len, len * tanA);
      B.mesh.material.uniforms.uTime.value = time;
      B.mesh.material.uniforms.uIntensity.value = beamI;
      B.mesh.material.uniforms.uDir.value.copy(B.dir);
      B.mesh.material.uniforms.uApex.value.copy(B.apex);
      B.fixture.quaternion.copy(qTmp);
      const t = (-3.6 - B.apex.y) / B.dir.y;
      B.spot.position.set(B.apex.x + B.dir.x * t, -3.585, B.apex.z + B.dir.z * t);
      const rad = t * tanA * 2.3;
      B.spot.scale.set(rad, rad * (1 / Math.max(0.35, -B.dir.y)), 1);
      B.spot.material.uniforms.uIntensity.value = beamI;
      beamU.uBeamPos.value[i].copy(B.apex);
      beamU.uBeamDir.value[i].copy(B.dir);
    }
    haze.material.uniforms.uTime.value = time;
    haze.material.uniforms.uPulse.value = kick;
    particles.material.uniforms.uTime.value = time;
    particles.material.uniforms.uPulse.value = kick;

    // --- speaker, pad, VU
    booth.cones.forEach((c) => { c.position.z = 1.38 + kick * 0.07; });
    beatPhase = playing ? Math.floor(groove.ctx.currentTime * (128 / 60)) : Math.floor(time * 0.8);
    deckA.pads.forEach((m, i) => { const on = beatPhase % 8 === i ? 1 : 0; m.emissiveIntensity += ((0.35 + on * 2.6) - m.emissiveIntensity) * Math.min(1, dt * 10); });
    deckB.pads.forEach((m, i) => { const on = (beatPhase + 4) % 8 === i ? 1 : 0; m.emissiveIntensity += ((0.3 + on * 1.8) - m.emissiveIntensity) * Math.min(1, dt * 10); });
    const lv = playing ? Math.min(1, L.level * 1.6 + kick * 0.25) : 0.25 + 0.06 * Math.sin(time * 1.4);
    mixer.vuL.uniforms.uLevel.value = lv;
    mixer.vuR.uniforms.uLevel.value = Math.min(1, lv * 0.96 + (playing ? L.high * 0.2 : 0.02));
    mixer.xfader.position.x = Math.sin(time * 0.35) * 0.22;
    deckA.cap.position.z = 0.5 + Math.sin(time * 0.2) * 0.08;
    deckA.playRing.color.copy(CYAN).multiplyScalar(1.8 + kick * 1.6);

    // --- layar deck (≈30 fps)
    const tc = playing ? groove.ctx.currentTime : time;
    deckA.screen.draw(tc, playing, dt);
    deckB.screen.draw(tc * 0.97 + 40, playing, dt);

    bloom.strength = (isMobile ? 0.66 : 0.78) + kick * 0.16;
    composer.render(dt);
  }

  // satu frame awal agar tidak kosong
  tick(1 / 60);

  // hook inspeksi QA, hanya aktif dengan ?debug di URL
  if (/[?&]debug\b/.test(location.search)) window.__bbzStage = { scene, camera, haze, particles, beams, bloom, quality: qs, renderer };

  return {
    tick,
    slots,
    setVisible(v) {
      visible = v;
      document.documentElement.classList.toggle('stage-off', !v);
    },
    refresh() { computeKeys(); resize(true); },
    dispose() {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointer);
      renderer.dispose();
    },
  };
}
