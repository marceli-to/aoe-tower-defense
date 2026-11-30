import * as THREE from 'three';
import type { MapDef } from '../data/schema';
import type { ResourceSite } from '../sim/types';
import { TILE } from './camera';
import { box, mat } from './models/kit';
import { bakedGlb, bakedScenery, finalPropPath, type BakedProp } from './models/library';
import { COLORS } from './palette';
import { OCCLUDER_LAYER } from './post';

/**
 * Trees, rocks and bushes (instanced, one draw per kind) and the resource sites. Final props
 * (`models/props/tree_oak.glb`, `resource_gold.glb` …) replace the KayKit / code placeholders.
 */
type DecorType = MapDef['decor'][number]['type'];

/** `size`: target height for trees, largest extent for low props (rocks are wide, not tall). */
const PLACEHOLDER: Record<DecorType, { scenery: string; size: number; by: 'height' | 'extent' }> = {
  oak: { scenery: 'tree_single_A', size: 4.6, by: 'height' },
  pine: { scenery: 'tree_single_B', size: 5.2, by: 'height' },
  birch: { scenery: 'tree_single_A', size: 3.9, by: 'height' },
  rock: { scenery: 'rock_single_C', size: 1.3, by: 'extent' },
  bush: { scenery: '', size: 0.8, by: 'height' },
  stump: { scenery: 'tree_single_A_cut', size: 1.0, by: 'extent' },
};

function bushProp(): BakedProp {
  const geo = new THREE.IcosahedronGeometry(0.55, 1);
  geo.scale(1, 0.75, 1);
  geo.translate(0, 0.38, 0);
  geo.computeBoundingBox();
  return { geometry: geo, material: mat(COLORS.leaf), height: 0.8, size: 1.1 };
}

function propFor(type: DecorType): { prop: BakedProp; scale: number } | null {
  const final = finalPropPath(`tree_${type}`) ?? finalPropPath(type);
  if (final) {
    const p = bakedGlb(final);
    if (p) return { prop: p, scale: 1 };
  }
  const ph = PLACEHOLDER[type];
  const p = ph.scenery ? bakedScenery(ph.scenery) : bushProp();
  if (!p) return null;
  return { prop: p, scale: ph.size / Math.max(0.01, ph.by === 'height' ? p.height : p.size) };
}

export interface Decor {
  group: THREE.Group;
  /** Removes a felled tree (index into `map.decor`). */
  remove(index: number): void;
}

export function buildDecor(map: MapDef): Decor {
  const g = new THREE.Group();
  const where = new Map<number, { mesh: THREE.InstancedMesh; i: number }>();
  const byType = new Map<DecorType, { d: MapDef['decor'][number]; index: number }[]>();
  map.decor.forEach((d, index) => {
    const list = byType.get(d.type) ?? [];
    list.push({ d, index });
    byType.set(d.type, list);
  });
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (const [type, list] of byType) {
    const p = propFor(type);
    if (!p) continue;
    const inst = new THREE.InstancedMesh(p.prop.geometry, p.prop.material, list.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.layers.enable(OCCLUDER_LAYER);
    list.forEach(({ d, index }, i) => {
      where.set(index, { mesh: inst, i });
      const s = p.scale * d.scale;
      q.setFromAxisAngle(up, d.rot);
      m.compose(new THREE.Vector3(d.x * TILE, 0, d.y * TILE), q, new THREE.Vector3(s, s, s));
      inst.setMatrixAt(i, m);
    });
    inst.instanceMatrix.needsUpdate = true;
    g.add(inst);
  }
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  return {
    group: g,
    remove(index) {
      const w = where.get(index);
      if (!w) return;
      w.mesh.setMatrixAt(w.i, zero);
      w.mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Resource sites: berry bushes, gold and stone piles, log stacks. Shrink as they are used up. */
export class ResourceView {
  readonly root = new THREE.Group();
  private views = new Map<number, { group: THREE.Group; full: number }>();

  sync(sites: readonly ResourceSite[]): void {
    const seen = new Set<number>();
    for (const s of sites) {
      // Farms are buildings; trees are drawn by the decor.
      if (s.type === 'farm' || s.decor !== undefined) continue;
      seen.add(s.id);
      let v = this.views.get(s.id);
      if (!v) {
        v = { group: buildSite(s), full: s.amount };
        v.group.position.set((s.x + 0.5) * TILE, 0, (s.y + 0.5) * TILE);
        this.root.add(v.group);
        this.views.set(s.id, v);
      }
      const left = s.amount / v.full;
      v.group.visible = s.amount > 0;
      v.group.scale.setScalar(0.45 + 0.55 * Math.sqrt(left));
    }
    for (const [id, v] of this.views) {
      if (!seen.has(id)) {
        v.group.removeFromParent();
        this.views.delete(id);
      }
    }
  }
}

function buildSite(s: ResourceSite): THREE.Group {
  const g = new THREE.Group();
  const final = finalPropPath(`resource_${s.type}`);
  const baked = final ? bakedGlb(final) : null;
  if (baked) {
    const m = new THREE.Mesh(baked.geometry, baked.material);
    m.castShadow = true;
    g.add(m);
    return g;
  }
  const seed = s.x * 31 + s.y * 17;
  const rnd = (i: number): number => {
    const v = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  if (s.type === 'berries') {
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55 + rnd(i) * 0.2, 1), mat(COLORS.leaf));
      b.scale.y = 0.75;
      b.position.set((rnd(i + 3) - 0.5) * 1.0, 0.4, (rnd(i + 6) - 0.5) * 1.0);
      b.castShadow = true;
      g.add(b);
      for (let k = 0; k < 6; k++) {
        const berry = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), mat(COLORS.berry));
        const a = rnd(i * 10 + k) * Math.PI * 2;
        berry.position.set(b.position.x + Math.cos(a) * 0.5, 0.45 + rnd(k + 20) * 0.35, b.position.z + Math.sin(a) * 0.5);
        g.add(berry);
      }
    }
  } else if (s.type === 'gold' || s.type === 'stone') {
    const base = s.type === 'gold' ? COLORS.stoneDark : COLORS.stone;
    for (let i = 0; i < 7; i++) {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35 + rnd(i) * 0.35, 0), mat(i % 2 === 0 ? base : s.type === 'gold' ? COLORS.gold : COLORS.stoneLight));
      r.position.set((rnd(i + 1) - 0.5) * 1.5, 0.2 + rnd(i + 2) * 0.3, (rnd(i + 4) - 0.5) * 1.5);
      r.rotation.set(rnd(i + 5) * 3, rnd(i + 6) * 3, 0);
      r.castShadow = true;
      g.add(r);
    }
    if (s.type === 'gold') for (let i = 0; i < 5; i++) {
      const nug = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshLambertMaterial({ color: COLORS.gold, emissive: '#5a4000' }));
      nug.position.set((rnd(i + 30) - 0.5) * 1.4, 0.55 + rnd(i + 31) * 0.25, (rnd(i + 32) - 0.5) * 1.4);
      g.add(nug);
    }
  } else {
    // A stack of logs.
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 3 - row; i++) {
        const l = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.5, 8), mat(COLORS.log));
        l.rotation.z = Math.PI / 2;
        l.position.set(0, 0.18 + row * 0.32, (i - (2 - row) / 2) * 0.38);
        l.castShadow = true;
        g.add(l);
      }
    }
    box(g, 0.5, 0.35, 0.5, COLORS.timberDark, 0.9, 0, 0.6);
  }
  return g;
}
