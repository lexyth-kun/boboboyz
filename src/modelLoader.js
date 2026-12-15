/**
 * Model loader .glb (GLB-ready).
 *
 * Default: enableGlbModels = false → TIDAK ada request ke /assets/models/*.glb,
 * jadi console bersih (0 error 404) selama file belum ditaruh.
 *
 * Cara mengaktifkan nanti:
 *   1. Taruh file di public/assets/models/ (nama sesuai MODEL_CONFIG.slots di bawah).
 *   2. Ubah enableGlbModels menjadi true  (atau uji cepat dengan ?glb=1 di URL).
 *   3. Build ulang. Model otomatis di-skala & diposisikan mengikuti bounding box
 *      mesh prosedural di slot yang sama, lalu mesh prosedural disembunyikan.
 *      Karena model dimasukkan ke grup slot yang SAMA, semua animasi GSAP
 *      ScrollTrigger (kamera, tilt slot, lift) tetap berjalan tanpa ubah kode.
 *   4. Opsional: beri nama node piringan di Blender sesuai `spinNode`
 *      (mis. "Platter") supaya ikut berputar 33⅓ rpm seperti versi prosedural.
 */
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const MODEL_CONFIG = {
  enableGlbModels: false,
  basePath: '/assets/models/',
  slots: {
    deckA: { file: 'cdj-deck.glb', spinNode: 'Platter' },
    deckB: { file: 'cdj-deck.glb', spinNode: 'Platter' },
    mixer: { file: 'dj-mixer.glb' },
  },
};

export function glbEnabled() {
  if (MODEL_CONFIG.enableGlbModels) return true;
  try {
    return new URLSearchParams(window.location.search).get('glb') === '1';
  } catch {
    return false;
  }
}

/** Bounding box di ruang lokal slot (abaikan bidang bayangan transparan). */
function localBox(obj, slot) {
  slot.updateMatrixWorld(true);
  const inv = slot.matrixWorld.clone().invert();
  const box = new Box3();
  obj.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.every((m) => m && m.transparent && !m.isMeshPhysicalMaterial)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).applyMatrix4(inv));
  });
  return box;
}

function fitInto(model, target, slot) {
  const tb = localBox(target, slot);
  const mb = localBox(model, slot);
  const ts = tb.getSize(new Vector3());
  const ms = mb.getSize(new Vector3());
  if (tb.isEmpty() || mb.isEmpty() || ms.x <= 0 || ms.z <= 0) return;
  model.scale.multiplyScalar(Math.min(ts.x / ms.x, ts.z / ms.z));
  const mb2 = localBox(model, slot);
  const mc = mb2.getCenter(new Vector3());
  const tc = tb.getCenter(new Vector3());
  // sejajarkan tengah XZ dan alas Y di ruang lokal slot
  model.position.add(new Vector3(tc.x - mc.x, tb.min.y - mb2.min.y, tc.z - mc.z));
}

/**
 * @param {Record<string, import('three').Group>} slots  grup slot dari booth (deckA, deckB, mixer)
 * @param {{ renderer?: import('three').WebGLRenderer, onSpin?: (node: import('three').Object3D, slot: string) => void }} opts
 * @returns {Promise<string[]>} nama slot yang berhasil diganti
 */
export async function loadStageModels(slots, opts = {}) {
  if (!glbEnabled()) return [];
  const loader = new GLTFLoader();
  const cache = new Map();
  const load = (file) => {
    if (!cache.has(file)) cache.set(file, loader.loadAsync(MODEL_CONFIG.basePath + file));
    return cache.get(file);
  };
  const replaced = [];
  await Promise.all(
    Object.entries(MODEL_CONFIG.slots).map(async ([name, cfg]) => {
      const slot = slots[name];
      if (!slot) return;
      try {
        const gltf = await load(cfg.file);
        const model = gltf.scene.clone(true);
        model.name = `glb-${name}`;
        model.traverse((o) => {
          if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; }
        });
        const procedural = slot.userData.procedural;
        slot.add(model);
        if (procedural) {
          fitInto(model, procedural, slot);
          procedural.visible = false;
        }
        if (cfg.spinNode) {
          const node = model.getObjectByName(cfg.spinNode);
          if (node && opts.onSpin) opts.onSpin(node, name);
        }
        replaced.push(name);
      } catch (err) {
        // Tetap pakai mesh prosedural jika file belum ada / gagal dimuat
        console.warn(`[modelLoader] ${cfg.file} tidak dimuat, memakai versi prosedural.`, err?.message || err);
      }
    }),
  );
  return replaced;
}
