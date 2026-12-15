import * as THREE from 'three';

export const BEAM_COUNT = 5;

const NOISE = /* glsl */ `
float hash13(vec3 p){ p = fract(p*0.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec3 p){
  vec3 i = floor(p); vec3 f = fract(p); f = f*f*(3.0-2.0*f);
  float n000=hash13(i), n100=hash13(i+vec3(1,0,0)), n010=hash13(i+vec3(0,1,0)), n110=hash13(i+vec3(1,1,0));
  float n001=hash13(i+vec3(0,0,1)), n101=hash13(i+vec3(1,0,1)), n011=hash13(i+vec3(0,1,1)), n111=hash13(i+vec3(1,1,1));
  return mix(mix(mix(n000,n100,f.x),mix(n010,n110,f.x),f.y), mix(mix(n001,n101,f.x),mix(n011,n111,f.x),f.y), f.z);
}
float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=0.5; } return s; }
`;

const BEAM_LIGHT = /* glsl */ `
uniform vec3 uBeamPos[${BEAM_COUNT}];
uniform vec3 uBeamDir[${BEAM_COUNT}];
uniform vec3 uBeamCol[${BEAM_COUNT}];
uniform float uBeamTan;
vec3 beamLight(vec3 p){
  vec3 acc = vec3(0.0);
  for(int i=0;i<${BEAM_COUNT};i++){
    vec3 v = p - uBeamPos[i];
    float t = dot(v, uBeamDir[i]);
    if (t <= 0.0) continue;
    float rr = length(v - uBeamDir[i]*t);
    float R = t*uBeamTan + 0.06;
    float inside = 1.0 - smoothstep(R*0.45, R, rr);
    acc += uBeamCol[i] * inside * exp(-t*0.085);
  }
  return acc;
}
`;

export function createBeamUniforms() {
  return {
    uBeamPos: { value: Array.from({ length: BEAM_COUNT }, () => new THREE.Vector3()) },
    uBeamDir: { value: Array.from({ length: BEAM_COUNT }, () => new THREE.Vector3(0, -1, 0)) },
    uBeamCol: { value: Array.from({ length: BEAM_COUNT }, () => new THREE.Vector3()) },
    uBeamTan: { value: Math.tan(THREE.MathUtils.degToRad(7.5)) },
  };
}

/* ---------------- LED wall (dot-matrix kinetik, 2 baris) ---------------- */
export function createLedMaterial({ rowA, rowB, cells, split = 0.32, aspect, colors, bright = 1 }) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uRowA: { value: rowA },
      uRowB: { value: rowB },
      uCells: { value: new THREE.Vector2(cells[0], cells[1]) },
      uSplit: { value: split },
      uAspect: { value: aspect },
      uAspA: { value: rowA.userData.aspect },
      uAspB: { value: rowB ? rowB.userData.aspect : 1 },
      uOffA: { value: 0 },
      uOffB: { value: 0 },
      uPulse: { value: 0 },
      uBright: { value: bright },
      uTime: { value: 0 },
      uC1: { value: new THREE.Color(colors[0]) },
      uC2: { value: new THREE.Color(colors[1]) },
      uC3: { value: new THREE.Color(colors[2]) },
      uHasB: { value: rowB ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uRowA; uniform sampler2D uRowB;
      uniform vec2 uCells; uniform float uSplit, uAspect, uAspA, uAspB, uOffA, uOffB, uPulse, uBright, uTime, uHasB;
      uniform vec3 uC1, uC2, uC3;
      varying vec2 vUv;
      float sampleRow(sampler2D t, vec2 uv, float y0, float y1, float asp, float off){
        float h = y1 - y0;
        float v = (uv.y - y0) / h;
        if (v < 0.0 || v > 1.0) return 0.0;
        float u = uv.x * uAspect / (h * asp) + off;
        return texture2D(t, vec2(u, v)).r;
      }
      void main(){
        vec2 g = vUv * uCells;
        vec2 cell = floor(g);
        vec2 f = fract(g) - 0.5;
        vec2 suv = (cell + 0.5) / uCells;
        float m;
        if (uHasB > 0.5) {
          m = max(sampleRow(uRowA, suv, uSplit + 0.04, 0.97, uAspA, uOffA), sampleRow(uRowB, suv, 0.04, uSplit - 0.03, uAspB, uOffB));
        } else {
          m = sampleRow(uRowA, suv, 0.08, 0.92, uAspA, uOffA);
        }
        float px = fwidth(g.x);
        float d = length(f);
        float r = 0.33;
        float dotm = 1.0 - smoothstep(r - px, r + px, d);
        float halo = exp(-d*d*12.0) * 0.45;
        float far = smoothstep(0.3, 0.75, px);
        float shape = mix(dotm + halo, 0.6, far);
        float x = vUv.x;
        vec3 grad = x < 0.5 ? mix(uC1, uC2, x*2.0) : mix(uC2, uC3, (x-0.5)*2.0);
        float band = 0.82 + 0.18 * sin(vUv.x * 5.0 - uTime * 0.4);
        vec3 lit = grad * m * (uBright * band + uPulse);
        vec3 off = vec3(0.045, 0.03, 0.085) * (1.0 - m);
        vec3 col = (lit + off) * shape;
        float vx = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x);
        float vy = smoothstep(0.0, 0.03, vUv.y) * smoothstep(1.0, 0.97, vUv.y);
        gl_FragColor = vec4(col * vx * vy, 1.0);
      }
    `,
  });
}

/* ---------------- Beam lampu sorot (volumetrik aditif) ---------------- */
export function createBeamMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uIntensity: { value: 1 }, uTime: { value: 0 }, uDir: { value: new THREE.Vector3(0, -1, 0) }, uApex: { value: new THREE.Vector3() } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vWorld; varying vec3 vN; varying float vAlong;
      void main(){
        vAlong = -position.y;
        vec4 w = modelMatrix * vec4(position,1.0);
        vWorld = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uIntensity; uniform float uTime; uniform vec3 uDir; uniform vec3 uApex;
      varying vec3 vWorld; varying vec3 vN; varying float vAlong;
      ${NOISE}
      void main(){
        vec3 V = normalize(cameraPosition - vWorld);
        float facing = abs(dot(normalize(vN), V));
        float core = pow(facing, 2.4);
        float fall = pow(clamp(1.0 - vAlong, 0.0, 1.0), 1.7) * smoothstep(0.0, 0.03, vAlong);
        float n = vnoise(vWorld * 0.9 + vec3(0.0, uTime * 0.18, uTime * 0.07));
        // redam saat kamera melihat beam dari ujung / berada di dalam kerucut (hindari layar silau)
        float endOn = 1.0 - smoothstep(0.55, 0.9, abs(dot(V, uDir)));
        vec3 cv = cameraPosition - uApex; float ct = dot(cv, uDir);
        float cr = length(cv - uDir * ct);
        float inside = ct > 0.0 ? smoothstep(ct * 0.13 + 0.2, ct * 0.13 + 2.2, cr) : 1.0;
        float a = core * fall * (0.5 + 0.6 * n) * uIntensity * 0.32 * endOn * inside;
        gl_FragColor = vec4(uColor * a, 1.0);
      }
    `,
  });
}

/* ---------------- Haze (billboard fbm yang menangkap cahaya beam) ---------------- */
export function createHaze(count, beamUniforms, rand) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uDensity: { value: 0.62 }, uPulse: { value: 0 }, uAmbient: { value: new THREE.Color('#3b1a7a') }, ...beamUniforms },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aSize; attribute float aSeed;
      varying vec3 vWorld; varying vec2 vUv; varying float vSeed;
      void main(){
        vec3 center = (modelMatrix * instanceMatrix * vec4(0.0,0.0,0.0,1.0)).xyz;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 wp = center + (right * position.x + up * position.y) * aSize;
        vWorld = wp; vUv = uv; vSeed = aSeed;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uDensity, uPulse; uniform vec3 uAmbient;
      varying vec3 vWorld; varying vec2 vUv; varying float vSeed;
      ${NOISE}
      ${BEAM_LIGHT}
      void main(){
        float r = length(vUv - 0.5) * 2.0;
        float mask = smoothstep(1.0, 0.15, r);
        float n = fbm(vec3(vUv * 2.4 + vSeed * 13.0, uTime * 0.06 + vSeed));
        n = smoothstep(0.32, 0.85, n);
        vec3 light = uAmbient * 0.05 + beamLight(vWorld) * (0.5 + uPulse * 0.25);
        float near = smoothstep(1.5, 6.0, distance(cameraPosition, vWorld));
        float a = mask * n * uDensity * near;
        gl_FragColor = vec4(light * a, 1.0);
      }
    `,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const sizes = new Float32Array(count), seeds = new Float32Array(count);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const x = (rand() * 2 - 1) * 8;
    const y = -3 + rand() * 6.5;
    const z = -1.5 + rand() * 9;
    m4.makeTranslation(x, y, z);
    mesh.setMatrixAt(i, m4);
    sizes[i] = 5 + rand() * 6;
    seeds[i] = rand();
  }
  geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(sizes, 1));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}

/* ---------------- Partikel debu di dalam cahaya ---------------- */
export function createParticles(count, beamUniforms, rand) {
  const pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rand() * 2 - 1) * 9;
    pos[i * 3 + 1] = rand() * 10;
    pos[i * 3 + 2] = -2.5 + rand() * 13;
    seed[i] = rand();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSize: { value: 26 }, uPR: { value: 1 }, uPulse: { value: 0 }, ...beamUniforms },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aSeed; uniform float uTime, uSize, uPR, uPulse;
      varying vec3 vCol; varying float vA;
      ${BEAM_LIGHT}
      void main(){
        vec3 p = position;
        p.y = -3.6 + mod(p.y + uTime * (0.05 + aSeed * 0.08), 10.0);
        p.x += sin(uTime * 0.13 + aSeed * 40.0) * 0.4;
        p.z += cos(uTime * 0.11 + aSeed * 23.0) * 0.4;
        vec4 w = modelMatrix * vec4(p, 1.0);
        vec3 bl = beamLight(w.xyz);
        vCol = vec3(0.32, 0.22, 0.6) * 0.12 + bl * (1.3 + uPulse * 0.6);
        vA = 0.35 + 0.65 * fract(aSeed * 7.13);
        vec4 mv = viewMatrix * w;
        vA *= smoothstep(0.6, 2.5, -mv.z);
        gl_PointSize = min(uSize * (0.35 + aSeed * 0.75) * uPR / max(0.5, -mv.z), 28.0 * uPR);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vCol; varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(vCol * a * a * vA, 1.0);
      }
    `,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  return pts;
}

/* ---------------- Spot cahaya di lantai ---------------- */
export function createFloorSpotMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uIntensity: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uIntensity; varying vec2 vUv;
      void main(){
        float r = length(vUv - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, r);
        a = a * a * (0.6 + 0.4 * smoothstep(0.9, 0.55, r));
        gl_FragColor = vec4(uColor * a * uIntensity * 0.4, 1.0);
      }
    `,
  });
}

/* ---------------- Layar VU meter mixer ---------------- */
export function createVuMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uLevel: { value: 0.2 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uLevel; varying vec2 vUv;
      void main(){
        float segs = 14.0;
        float s = floor(vUv.y * segs);
        float fy = fract(vUv.y * segs);
        float gap = smoothstep(0.08, 0.2, fy) * smoothstep(0.92, 0.8, fy);
        float side = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        float on = step(s / segs, uLevel);
        float k = s / (segs - 1.0);
        vec3 c = k < 0.55 ? mix(vec3(0.02,0.71,0.83), vec3(0.58,0.2,0.92), k/0.55) : mix(vec3(0.58,0.2,0.92), vec3(0.93,0.28,0.6), (k-0.55)/0.45);
        vec3 col = c * (on * 3.0 + 0.08) * gap * side;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
