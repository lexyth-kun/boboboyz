import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createVuMaterial } from './fx.js';
import { DeckScreen } from './textures.js';

const C = {
  magenta: new THREE.Color('#EC4899'),
  cyan: new THREE.Color('#06B6D4'),
  purple: new THREE.Color('#9333EA'),
  violet: new THREE.Color('#6D28D9'),
};

// Dimensi deck (unit lokal; origin = tengah bawah bodi)
export const DECK = { W: 2.6, D: 3.1, H: 0.24, jx: -0.12, jz: 0.36, jr: 1.15 };

function materials(env) {
  return {
    body: new THREE.MeshPhysicalMaterial({ color: '#1b1628', metalness: 0.85, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.25, envMapIntensity: 1.1 }),
    face: new THREE.MeshPhysicalMaterial({ color: '#0e0a18', metalness: 0.7, roughness: 0.5, clearcoat: 0.3, envMapIntensity: 0.9 }),
    well: new THREE.MeshStandardMaterial({ color: '#040208', metalness: 0.4, roughness: 0.8 }),
    chrome: new THREE.MeshPhysicalMaterial({ color: '#e4e0f0', metalness: 1, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.5 }),
    platter: new THREE.MeshStandardMaterial({ color: '#0a0712', metalness: 0.6, roughness: 0.45 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#15101f', metalness: 0.1, roughness: 0.7 }),
    vinylEdge: new THREE.MeshPhysicalMaterial({ color: '#050307', metalness: 0.2, roughness: 0.25, clearcoat: 1 }),
    table: new THREE.MeshPhysicalMaterial({ color: '#100c1c', metalness: 0.35, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3 }),
    truss: new THREE.MeshStandardMaterial({ color: '#2a2438', metalness: 0.9, roughness: 0.35 }),
    speaker: new THREE.MeshStandardMaterial({ color: '#0d0a15', metalness: 0.2, roughness: 0.75 }),
    cone: new THREE.MeshStandardMaterial({ color: '#1a1526', metalness: 0.3, roughness: 0.55 }),
    env,
  };
}

function emissive(color, intensity = 3) {
  return new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(intensity), toneMapped: true });
}

/* ---------- Vinyl ber-ulir: kilau anisotropik bergantung sudut pandang ---------- */
function createVinylMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uL1: { value: new THREE.Vector3(-0.5, 0.8, -0.4).normalize() },
      uL2: { value: new THREE.Vector3(0.6, 0.7, 0.3).normalize() },
      uC1: { value: new THREE.Color('#EC4899').multiplyScalar(1.1) },
      uC2: { value: new THREE.Color('#22D3EE').multiplyScalar(0.9) },
      uRot: { value: 0 },
      uPulse: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld; varying vec3 vT; varying vec3 vN; varying vec2 vP;
      uniform float uRot;
      void main(){
        vec3 p = position;
        float c = cos(-uRot), s = sin(-uRot);
        vP = vec2(c*p.x - s*p.y, s*p.x + c*p.y);
        vec3 t = normalize(vec3(-p.y, p.x, 0.0) + 1e-5);
        vT = normalize(mat3(modelMatrix) * t);
        vN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
        vec4 w = modelMatrix * vec4(p, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uL1, uL2, uC1, uC2; uniform float uPulse;
      varying vec3 vWorld; varying vec3 vT; varying vec3 vN; varying vec2 vP;
      float sheen(vec3 L, vec3 V, vec3 N, vec3 T){
        vec3 H = normalize(L + V);
        vec3 Hp = H - N * dot(H, N);
        float lh = length(Hp);
        if (lh < 1e-4) return 0.0;
        float a = abs(dot(normalize(Hp), normalize(T)));
        return pow(a, 26.0) * smoothstep(0.0, 0.4, dot(H, N));
      }
      void main(){
        float r = length(vP);
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 N = normalize(vN); vec3 T = normalize(vT);
        float grooves = 0.62 + 0.38 * sin(r * 1100.0);
        float gaps = 0.0;
        gaps += 1.0 - smoothstep(0.0, 0.006, abs(r - 0.5));
        gaps += 1.0 - smoothstep(0.0, 0.006, abs(r - 0.62));
        gaps += 1.0 - smoothstep(0.0, 0.006, abs(r - 0.74));
        gaps += 1.0 - smoothstep(0.0, 0.006, abs(r - 0.86));
        float runout = smoothstep(0.37, 0.4, r);
        grooves = mix(1.0, grooves, runout) * (1.0 - gaps * 0.5);
        vec3 col = vec3(0.010, 0.008, 0.016);
        col += uC1 * sheen(uL1, V, N, T) * 0.5 * grooves;
        col += uC2 * sheen(uL2, V, N, T) * 0.45 * grooves;
        // kilau spekular lebar halus
        col += vec3(0.05, 0.04, 0.08) * pow(max(dot(reflect(-V, N), normalize(uL1 + uL2)), 0.0), 8.0);
        float edge = smoothstep(0.955, 0.985, r);
        col += vec3(0.12, 0.1, 0.18) * edge;
        col *= 1.0 + uPulse * 0.25;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/* ---------- Cincin OLED timecode di tepi jog ---------- */
function createOledMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uHead: { value: 0 }, uPulse: { value: 0 }, uC1: { value: C.magenta.clone() }, uC2: { value: C.cyan.clone() } },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uHead, uPulse; uniform vec3 uC1, uC2;
      varying vec2 vP;
      void main(){
        float a = atan(vP.y, vP.x) / 6.2831853 + 0.5;
        float r = length(vP);
        float segs = 96.0;
        float id = floor(a * segs);
        float fr = fract(a * segs);
        float gap = smoothstep(0.1, 0.22, fr) * smoothstep(0.9, 0.78, fr);
        float d = fract(uHead - (id + 0.5) / segs);
        float tail = exp(-d * 7.0);
        float tick = step(0.5, fract(id / 12.0 + 0.04)) * 0.0 + (mod(id, 12.0) < 0.5 ? 1.0 : 0.0);
        vec3 col = mix(uC1, uC2, tail) * (0.16 + tail * 3.2 + uPulse * 0.5) + vec3(1.0) * tick * 0.6;
        float band = smoothstep(1.0, 1.012, r) * smoothstep(1.075, 1.062, r);
        gl_FragColor = vec4(col * gap * band, 1.0);
      }
    `,
  });
}

/* ---------- EQ spektrum melingkar (instanced) ---------- */
function createEqRing(count = 96, radius = 1.2) {
  const geo = new THREE.BoxGeometry(0.034, 1, 0.034);
  geo.translate(0, 0.5, 0);
  const heights = new Float32Array(count).fill(0.05);
  const angles = new Float32Array(count);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uPulse: { value: 0 }, uC1: { value: C.magenta.clone() }, uC2: { value: C.purple.clone() }, uC3: { value: C.cyan.clone() } },
    vertexShader: /* glsl */ `
      attribute float aH; attribute float aAng;
      varying float vY; varying float vAng; varying float vH;
      void main(){
        vec3 p = position; p.y *= aH;
        vY = position.y; vAng = aAng; vH = aH;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uPulse; uniform vec3 uC1, uC2, uC3;
      varying float vY; varying float vAng; varying float vH;
      void main(){
        float k = 0.5 + 0.5 * sin(vAng);
        vec3 base = k < 0.5 ? mix(uC1, uC2, k * 2.0) : mix(uC2, uC3, (k - 0.5) * 2.0);
        float glow = 0.35 + vY * 1.9 + uPulse * 0.4;
        gl_FragColor = vec4(base * glow * (0.8 + vH), 1.0);
      }
    `,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    angles[i] = a;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);
    m4.compose(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius), q, new THREE.Vector3(1, 1, 1));
    mesh.setMatrixAt(i, m4);
  }
  const hAttr = new THREE.InstancedBufferAttribute(heights, 1);
  hAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aH', hAttr);
  geo.setAttribute('aAng', new THREE.InstancedBufferAttribute(angles, 1));
  mesh.frustumCulled = false;
  // cincin dasar holografik
  const baseMat = new THREE.ShaderMaterial({
    uniforms: { uPulse: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uPulse; varying vec2 vP;
      void main(){
        float r = length(vP);
        float a = atan(vP.y, vP.x);
        float ring = exp(-pow((r - 1.2) * 34.0, 2.0));
        float soft = exp(-pow((r - 1.2) * 9.0, 2.0)) * 0.25;
        vec3 c = mix(vec3(0.93,0.28,0.6), vec3(0.02,0.71,0.83), 0.5 + 0.5 * sin(a));
        gl_FragColor = vec4(c * (ring * 1.6 + soft) * (0.7 + uPulse * 0.6), 1.0);
      }
    `,
  });
  const base = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.36, 192, 1), baseMat);
  base.rotation.x = -Math.PI / 2;
  base.position.y = 0.004;
  const group = new THREE.Group();
  group.add(mesh, base);
  return { group, mesh, heights, hAttr, baseMat, mat, count };
}

/* ---------- Unit deck (CDJ dengan vinyl) ---------- */
function createDeck(M, { label = 'DECK A', withEq = false, labelTex, shadowTex }) {
  const { W, D, H, jx, jz, jr } = DECK;
  const g = new THREE.Group();
  g.name = 'procedural-deck';
  const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 4, 0.07), M.body);
  body.position.y = H / 2;
  const face = new THREE.Mesh(new RoundedBoxGeometry(W - 0.1, 0.014, D - 0.1, 2, 0.006), M.face);
  face.position.y = H + 0.002;
  g.add(body, face);

  // bayangan kontak
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.9, D + 0.9), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.9, depthWrite: false, color: '#000' }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.004;
  g.add(sh);

  const top = H + 0.009;
  const jog = new THREE.Group();
  jog.position.set(jx, top, jz);
  g.add(jog);

  const well = new THREE.Mesh(new THREE.CylinderGeometry(jr, jr, 0.02, 96), M.well);
  well.position.y = -0.004;
  jog.add(well);

  const base = new THREE.Group();
  const lathe = new THREE.LatheGeometry(
    [new THREE.Vector2(0.975, 0), new THREE.Vector2(1.085, 0), new THREE.Vector2(1.112, 0.022), new THREE.Vector2(1.112, 0.05), new THREE.Vector2(1.088, 0.076), new THREE.Vector2(0.975, 0.076)],
    160,
  );
  base.add(new THREE.Mesh(lathe, M.chrome));
  const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.975, 0.975, 0.07, 96), M.platter);
  platter.position.y = 0.035;
  base.add(platter);
  jog.add(base);

  const oledMat = createOledMaterial();
  const oled = new THREE.Mesh(new THREE.RingGeometry(0.99, 1.085, 288, 1), oledMat);
  oled.rotation.x = -Math.PI / 2;
  oled.position.y = 0.0775;
  jog.add(oled);

  // Piringan berputar (vinyl + label)
  const spinner = new THREE.Group();
  spinner.position.y = 0.079;
  const vinylMat = createVinylMaterial();
  const vinyl = new THREE.Mesh(new THREE.CircleGeometry(0.965, 160), vinylMat);
  vinyl.rotation.x = -Math.PI / 2;
  vinyl.position.y = 0.007;
  const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.965, 0.965, 0.014, 160, 1, true), M.vinylEdge);
  edge.position.y = 0;
  const labelMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.33, 96),
    new THREE.MeshStandardMaterial({ map: labelTex, emissive: '#ffffff', emissiveMap: labelTex, emissiveIntensity: 0.55, roughness: 0.55, metalness: 0.1 }),
  );
  labelMesh.rotation.x = -Math.PI / 2;
  labelMesh.position.y = 0.0085;
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.08, 20), M.chrome);
  spindle.position.y = 0.04;
  spinner.add(vinyl, edge, labelMesh, spindle);
  jog.add(spinner);

  // EQ ring (khusus deck hero)
  let eq = null;
  if (withEq) {
    eq = createEqRing();
    eq.group.position.y = 0.005;
    jog.add(eq.group);
  }

  // Layar atas
  const screen = new DeckScreen(label);
  const tilt = 0.36;
  const bezel = new THREE.Mesh(new RoundedBoxGeometry(1.68, 0.07, 0.5, 2, 0.02), M.body);
  bezel.position.set(jx, H + 0.06, -1.29);
  bezel.rotation.x = tilt;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.4), new THREE.MeshBasicMaterial({ map: screen.texture, color: new THREE.Color(1.5, 1.5, 1.5) }));
  scr.rotation.x = -Math.PI / 2 + tilt;
  scr.position.set(jx, H + 0.098 + 0.004, -1.29 + 0.013);
  g.add(bezel, scr);

  // Pad performa
  const pads = [];
  const padGeo = new RoundedBoxGeometry(0.2, 0.035, 0.1, 2, 0.015);
  const padCols = [C.magenta, C.purple, C.cyan, C.violet];
  for (let i = 0; i < 8; i++) {
    const col = padCols[i % 4];
    const m = new THREE.MeshStandardMaterial({ color: '#1b1428', emissive: col, emissiveIntensity: 0.4, roughness: 0.5 });
    const p = new THREE.Mesh(padGeo, m);
    p.position.set(-0.98 + i * 0.245, H + 0.02, -0.98);
    g.add(p);
    pads.push(m);
  }

  // Tombol play / cue
  const btnGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.035, 40);
  const ringGeo = new THREE.TorusGeometry(0.085, 0.011, 10, 48);
  const playRing = emissive(C.cyan, 2.6);
  const cueRing = emissive(C.magenta, 2.6);
  [[-1.14, 1.38, playRing], [-0.86, 1.43, cueRing]].forEach(([x, z, rm]) => {
    const b = new THREE.Mesh(btnGeo, M.rubber); b.position.set(x, H + 0.02, z);
    const r = new THREE.Mesh(ringGeo, rm); r.rotation.x = Math.PI / 2; r.position.set(x, H + 0.04, z);
    g.add(b, r);
  });

  // Pitch fader
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.01, 1.5), M.well);
  slot.position.set(1.2, H + 0.008, 0.36);
  const cap = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.07, 0.1, 2, 0.02), M.chrome);
  cap.position.set(1.2, H + 0.04, 0.5);
  g.add(slot, cap);
  // Knob
  const knobGeo = new THREE.CylinderGeometry(0.07, 0.078, 0.07, 32);
  [[1.0, -1.32], [1.0, -1.08]].forEach(([x, z]) => {
    const k = new THREE.Mesh(knobGeo, M.rubber); k.position.set(x, H + 0.04, z); g.add(k);
  });
  // strip LED di tepi depan bodi
  const strip = new THREE.Mesh(new THREE.BoxGeometry(W - 0.3, 0.012, 0.012), emissive(withEq ? C.cyan : C.magenta, 1.6));
  strip.position.set(0, H * 0.55, D / 2 + 0.002);
  g.add(strip);

  return { group: g, jog, spinner, labelMesh, oled, oledMat, vinylMat, eq, screen, pads, playRing, cueRing, cap, base };
}

/* ---------- Mixer ---------- */
function createMixer(M, shadowTex) {
  const g = new THREE.Group();
  g.name = 'procedural-mixer';
  const W = 1.3, D = 3.1, H = 0.27;
  const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 4, 0.07), M.body);
  body.position.y = H / 2;
  const face = new THREE.Mesh(new RoundedBoxGeometry(W - 0.1, 0.014, D - 0.1, 2, 0.006), M.face);
  face.position.y = H + 0.002;
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.8, D + 0.8), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.85, depthWrite: false, color: '#000' }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.004;
  g.add(body, face, sh);
  const knobGeo = new THREE.CylinderGeometry(0.06, 0.068, 0.07, 28);
  const markGeo = new THREE.BoxGeometry(0.012, 0.012, 0.05);
  const markMat = emissive(new THREE.Color('#ffffff'), 1.6);
  [-0.33, 0.33].forEach((x) => {
    [-1.3, -1.06, -0.82, -0.58].forEach((z, i) => {
      const k = new THREE.Mesh(knobGeo, M.rubber); k.position.set(x, H + 0.04, z);
      k.rotation.y = (i * 0.9 + x) * 1.3;
      const mk = new THREE.Mesh(markGeo, markMat); mk.position.set(0, 0.037, -0.035); k.add(mk);
      g.add(k);
    });
  });
  const vuL = createVuMaterial(), vuR = createVuMaterial();
  [[-0.09, vuL], [0.09, vuR]].forEach(([x, m]) => {
    const vu = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.95), m);
    vu.rotation.x = -Math.PI / 2; vu.position.set(x, H + 0.011, -0.35);
    g.add(vu);
  });
  const slotGeo = new THREE.BoxGeometry(0.04, 0.01, 0.72);
  const capGeo = new RoundedBoxGeometry(0.15, 0.07, 0.09, 2, 0.02);
  const faders = [];
  [-0.33, 0.33].forEach((x) => {
    const s = new THREE.Mesh(slotGeo, M.well); s.position.set(x, H + 0.008, 0.55);
    const c = new THREE.Mesh(capGeo, M.chrome); c.position.set(x, H + 0.04, 0.4);
    g.add(s, c); faders.push(c);
  });
  const xs = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.01, 0.04), M.well); xs.position.set(0, H + 0.008, 1.3);
  const xc = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.07, 0.15, 2, 0.02), M.chrome); xc.position.set(0, H + 0.04, 1.3);
  g.add(xs, xc);
  return { group: g, vuL, vuR, faders, xfader: xc };
}

/* ---------- Booth lengkap ---------- */
export function createBooth({ env, labelTex, shadowTex }) {
  const M = materials(env);
  const root = new THREE.Group();
  root.name = 'booth-rig';

  // Meja booth
  const table = new THREE.Mesh(new RoundedBoxGeometry(7.8, 3.6, 3.4, 3, 0.08), M.table);
  table.position.y = -1.8;
  root.add(table);
  const top = new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.02, 3.3), new THREE.MeshStandardMaterial({ color: '#0a0712', roughness: 0.65, metalness: 0.2 }));
  top.position.y = 0.0;
  root.add(top);
  const neonTop = new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.035, 0.035), emissive(C.magenta, 2.4));
  neonTop.position.set(0, -0.18, 1.71);
  const neonBot = new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.035, 0.035), emissive(C.cyan, 3.2));
  neonBot.position.set(0, -3.05, 1.71);
  root.add(neonTop, neonBot);

  // Slot (grup) yang dianimasikan GSAP & bisa diganti model .glb
  const slots = {
    deckA: new THREE.Group(),
    mixer: new THREE.Group(),
    deckB: new THREE.Group(),
  };
  slots.deckA.name = 'slot-deckA';
  slots.mixer.name = 'slot-mixer';
  slots.deckB.name = 'slot-deckB';
  slots.deckA.position.set(2.08, 0.01, 0);
  slots.mixer.position.set(0, 0.01, 0);
  slots.deckB.position.set(-2.08, 0.01, 0);
  Object.values(slots).forEach((s) => root.add(s));

  const deckA = createDeck(M, { label: 'DECK A', withEq: true, labelTex, shadowTex });
  const deckB = createDeck(M, { label: 'DECK B', withEq: false, labelTex, shadowTex });
  const mixer = createMixer(M, shadowTex);
  slots.deckA.add(deckA.group);
  slots.deckB.add(deckB.group);
  slots.mixer.add(mixer.group);
  slots.deckA.userData.procedural = deckA.group;
  slots.deckB.userData.procedural = deckB.group;
  slots.mixer.userData.procedural = mixer.group;

  // Speaker stack kiri-kanan dengan cone yang memompa saat kick
  const cones = [];
  const coneGeo = new THREE.CylinderGeometry(0.55, 0.38, 0.12, 40);
  const dustGeo = new THREE.SphereGeometry(0.16, 20, 12);
  [-6.2, 6.2].forEach((x) => {
    const box = new THREE.Mesh(new RoundedBoxGeometry(1.7, 3.4, 1.5, 3, 0.05), M.speaker);
    box.position.set(x, -1.9, 0.6);
    root.add(box);
    [-0.85, -2.65].forEach((y) => {
      const c = new THREE.Mesh(coneGeo, M.cone);
      c.rotation.x = Math.PI / 2; c.position.set(x, y + 0.0, 1.38);
      const d = new THREE.Mesh(dustGeo, M.rubber); d.position.set(0, -0.06, 0); d.scale.set(1, 0.4, 1);
      c.add(d);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.018, 8, 48), emissive(x < 0 ? C.magenta : C.cyan, 2));
      ring.position.set(x, y, 1.36);
      root.add(c, ring);
      cones.push(c);
    });
  });

  // Truss & fixture lampu
  const trussY = 5.6;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(18, 0.22, 0.22), M.truss);
  bar.position.set(0, trussY, 1.2);
  root.add(bar);
  [-8.2, 8.2].forEach((x) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, 9.4, 0.22), M.truss);
    p.position.set(x, trussY - 4.6, 1.2);
    root.add(p);
  });

  return { root, slots, deckA, deckB, mixer, cones, M };
}
