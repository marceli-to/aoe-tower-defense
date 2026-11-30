import * as THREE from 'three';
import type { AgeIndex, StructureId } from '../data/types';
import type { Structure } from '../sim/types';
import { TILE } from './camera';
import { buildPlaceholder, type BuiltModel } from './models/buildings';
import { box, mat, teamMaterial } from './models/kit';
import { bakedGlb, finalPropPath } from './models/library';
import { COLORS, TEAM } from './palette';
import { OCCLUDER_LAYER } from './post';

/**
 * A structure on screen: final prop GLB (`models/props/<id>.glb`, the Town Center per age as
 * `town_center_<age>.glb`) or the code-built placeholder. Construction rises out of a scaffold;
 * tower arms (mangonel, scorpion, bombard) turn toward their target and kick when they fire.
 */
const AGE_SUFFIX = ['dark', 'feudal', 'castle', 'imperial'] as const;
const teamMat = teamMaterial(TEAM.def);

export function propLook(type: StructureId, age: AgeIndex): string {
  return type === 'town_center' ? `town_center_${AGE_SUFFIX[age]}` : type;
}

function buildModel(type: StructureId, age: AgeIndex): BuiltModel {
  const final = finalPropPath(propLook(type, age));
  const baked = final ? bakedGlb(final) : null;
  if (baked) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(baked.geometry, baked.material);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return { group: g, muzzleY: baked.height * 0.75, height: baked.height };
  }
  return buildPlaceholder(type, teamMat, age);
}

export class StructureView {
  readonly root = new THREE.Group();
  private model: BuiltModel;
  private type: StructureId;
  private age: AgeIndex;
  private scaffold: THREE.Group | null = null;
  private kick = 0;
  private flutter: THREE.Mesh[] = [];
  readonly id: number;

  constructor(b: Structure, age: AgeIndex) {
    this.id = b.id;
    this.type = b.type;
    this.age = age;
    this.root.position.set((b.x + b.w / 2) * TILE, 0, (b.y + b.h / 2) * TILE);
    this.model = buildModel(b.type, age);
    this.attachModel();
  }

  get height(): number {
    return this.model.height;
  }

  get muzzleY(): number {
    return this.model.muzzleY;
  }

  private attachModel(): void {
    this.root.add(this.model.group);
    this.model.group.traverse((o) => o.layers.enable(OCCLUDER_LAYER));
    this.flutter = [];
    this.model.group.traverse((o) => {
      if (o.userData['flutter']) this.flutter.push(o as THREE.Mesh);
    });
  }

  private rebuild(type: StructureId, age: AgeIndex): void {
    this.root.remove(this.model.group);
    this.type = type;
    this.age = age;
    this.model = buildModel(type, age);
    this.attachModel();
  }

  fired(): void {
    this.kick = 1;
  }

  update(b: Structure, age: AgeIndex, dt: number, time: number): void {
    const lookAge = b.type === 'town_center' ? age : 0;
    if (b.type !== this.type || lookAge !== this.age) this.rebuild(b.type, lookAge as AgeIndex);
    // Construction: the building rises inside a scaffold.
    const building = b.built < 1 || !!b.upgrading;
    const rise = b.built < 1 ? 0.15 + 0.85 * b.built : 1;
    this.model.group.scale.y = rise;
    if (building && !this.scaffold) {
      this.scaffold = scaffold(b.w, b.h, Math.max(2, Math.min(this.model.height, 6)));
      this.root.add(this.scaffold);
    } else if (!building && this.scaffold) {
      this.root.remove(this.scaffold);
      this.scaffold = null;
    }
    const arm = this.model.arm;
    if (arm) {
      // Face the target: the arm groups point along their local -z/+z; turn about y.
      const want = Math.PI / 2 - b.facing;
      let d = want - arm.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      arm.rotation.y += d * Math.min(1, dt * 6);
      if (this.type === 'mangonel_tower') arm.rotation.x = 0.55 - this.kick * 1.6;
      else arm.position.z = -this.kick * 0.25;
    }
    this.kick = Math.max(0, this.kick - dt * 2.5);
    for (const f of this.flutter) f.rotation.y = Math.sin(time * 3 + f.id) * 0.25;
  }

  dispose(): void {
    this.root.removeFromParent();
  }
}

function scaffold(w: number, h: number, height: number): THREE.Group {
  const g = new THREE.Group();
  const hx = (w * TILE) / 2;
  const hz = (h * TILE) / 2;
  const c = COLORS.log;
  for (const [x, z] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]] as const) box(g, 0.1, height, 0.1, c, x * 0.95, 0, z * 0.95);
  for (let y = 1; y < height; y += 1.4) {
    box(g, w * TILE, 0.08, 0.08, c, 0, y, -hz * 0.95);
    box(g, w * TILE, 0.08, 0.08, c, 0, y, hz * 0.95);
    box(g, 0.08, 0.08, h * TILE, c, -hx * 0.95, y, 0);
    box(g, 0.08, 0.08, h * TILE, c, hx * 0.95, y, 0);
  }
  return g;
}

/** Ghost of a structure for placement: a coloured footprint and the model see-through. */
export class BuildGhost {
  readonly root = new THREE.Group();
  private footprint: THREE.Mesh;
  private model: THREE.Group | null = null;
  private ring: THREE.Mesh;
  private type: StructureId | null = null;
  private readonly okMat = new THREE.MeshBasicMaterial({ color: COLORS.ghostOk, transparent: true, opacity: 0.35, depthWrite: false });
  private readonly badMat = new THREE.MeshBasicMaterial({ color: COLORS.ghostBad, transparent: true, opacity: 0.4, depthWrite: false });
  private readonly ghostMat = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false });

  constructor() {
    this.footprint = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.okMat);
    this.footprint.position.y = 0.04;
    this.footprint.renderOrder = 2;
    this.root.add(this.footprint);
    this.ring = rangeRing();
    this.root.add(this.ring);
    this.root.visible = false;
  }

  show(type: StructureId, age: AgeIndex, w: number, h: number, x: number, y: number, ok: boolean, range: number): void {
    if (type !== this.type) {
      if (this.model) this.root.remove(this.model);
      this.model = buildPlaceholder(type, teamMat, age).group;
      this.model.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.material = this.ghostMat;
          m.castShadow = false;
        }
      });
      this.root.add(this.model);
      this.type = type;
    }
    this.root.visible = true;
    this.root.position.set((x + w / 2) * TILE, 0, (y + h / 2) * TILE);
    this.footprint.scale.set(w * TILE, 1, h * TILE);
    this.footprint.material = ok ? this.okMat : this.badMat;
    this.ring.visible = range > 0;
    if (range > 0) {
      const r = (range + Math.max(w, h) / 2) * TILE;
      this.ring.scale.set(r, 1, r);
    }
  }

  hide(): void {
    this.root.visible = false;
  }
}

export function rangeRing(): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.97, 1, 64).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#f6e7a6', transparent: true, opacity: 0.55, depthWrite: false }),
  );
  ring.position.y = 0.06;
  ring.renderOrder = 3;
  return ring;
}

export { mat };
