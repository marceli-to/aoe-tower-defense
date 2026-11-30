import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { assetUrl, hasAsset, listAssets } from '../manifest';

/**
 * Loads GLBs once: the final art from game-pack-generator (`models/units/unit_<id>.glb`,
 * `models/props/<id>.glb`) when present, and the placeholders (Heerschar's gpg figures and props,
 * KayKit Medieval Hexagon scenery). Everything is cloned per use.
 */
const loader = new GLTFLoader();
const cache = new Map<string, Promise<GLTF | null>>();

export function loadGlb(path: string): Promise<GLTF | null> {
  let p = cache.get(path);
  if (!p) {
    p = loader.loadAsync(assetUrl(path)).catch((err: unknown) => {
      console.warn(`Could not load ${path}`, err);
      return null;
    });
    cache.set(path, p);
  }
  return p;
}

const ready = new Map<string, GLTF | null>();

/** Loads and remembers a set of GLBs so they can be used synchronously afterwards. */
export async function preload(paths: string[]): Promise<void> {
  await Promise.all(
    paths.map(async (p) => {
      ready.set(p, await loadGlb(p));
    }),
  );
}

export function loaded(path: string): GLTF | null {
  return ready.get(path) ?? null;
}

/** Final-art path for a unit, if the file exists. */
export function finalUnitPath(look: string): string | null {
  const p = `models/units/unit_${look}.glb`;
  return hasAsset(p) ? p : null;
}

export function finalPropPath(look: string): string | null {
  const p = `models/props/${look}.glb`;
  return hasAsset(p) ? p : null;
}

// ---------- Placeholder scenery (KayKit Medieval Hexagon) ----------

export const SCENERY_PATH = 'models/placeholder/medieval.glb';

export interface BakedProp {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** Height of the baked geometry in its own units. */
  height: number;
  /** Largest extent (x, y or z) in its own units. */
  size: number;
}

const baked = new Map<string, BakedProp>();

/** Every mesh under a named root of the scenery GLB baked into one geometry (for instancing). */
export function bakedScenery(name: string): BakedProp | null {
  const hit = baked.get(name);
  if (hit) return hit;
  const gltf = loaded(SCENERY_PATH);
  const root = gltf?.scene.getObjectByName(name);
  if (!root) return null;
  gltf!.scene.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const parts: THREE.BufferGeometry[] = [];
  let material: THREE.Material | null = null;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    material ??= mesh.material as THREE.Material;
    const g = new THREE.BufferGeometry();
    for (const a of ['position', 'normal', 'uv'] as const) {
      const attr = mesh.geometry.getAttribute(a);
      if (attr) g.setAttribute(a, attr.clone());
    }
    if (mesh.geometry.index) g.setIndex(mesh.geometry.index.clone());
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld));
    parts.push(g.index ? g.toNonIndexed() : g);
  });
  if (!parts.length || !material) return null;
  const geometry = parts.length === 1 ? parts[0]! : mergeGeometries(parts);
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox!;
  // Stand it on the ground, centred.
  geometry.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  const src = material as THREE.MeshStandardMaterial;
  const mat = new THREE.MeshLambertMaterial({ map: src.map ?? null, color: src.map ? 0xffffff : src.color });
  const prop = { geometry, material: mat, height: bb.max.y - bb.min.y, size: Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z) };
  baked.set(name, prop);
  return prop;
}

/** A prop GLB (final art) baked the same way. */
export function bakedGlb(path: string): BakedProp | null {
  const hit = baked.get(path);
  if (hit) return hit;
  const gltf = loaded(path);
  if (!gltf) return null;
  gltf.scene.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  let material: THREE.Material | null = null;
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    material ??= mesh.material as THREE.Material;
    const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    parts.push(g.index ? g.toNonIndexed() : g);
  });
  if (!parts.length || !material) return null;
  const geometry = parts.length === 1 ? parts[0]! : mergeGeometries(parts.map((p) => stripTo(p)));
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox!;
  const prop = { geometry, material, height: bb.max.y - bb.min.y, size: Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z) };
  baked.set(path, prop);
  return prop;
}

function stripTo(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const a of ['position', 'normal', 'uv'] as const) {
    const attr = g.getAttribute(a);
    if (attr) out.setAttribute(a, attr);
  }
  return out;
}

// ---------- Team masks for sheet-painted units ----------

const masks = new Map<string, HTMLImageElement>();

const maskPath = (glbPath: string): string => glbPath.replace(/\.glb$/, '.mask.png');

/** Loads the team masks that exist next to unit GLBs (`models/units/unit_<id>.mask.png`). */
export async function preloadMasks(): Promise<void> {
  const paths = listAssets('models/units/').filter((p) => p.endsWith('.mask.png'));
  await Promise.all(
    paths.map(
      (p) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            masks.set(p, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = assetUrl(p);
        }),
    ),
  );
}

/** The team mask for a unit GLB, if one was delivered. */
export function teamMask(glbPath: string): HTMLImageElement | null {
  return masks.get(maskPath(glbPath)) ?? null;
}
