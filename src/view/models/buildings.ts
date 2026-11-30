import * as THREE from 'three';
import type { AgeIndex, StructureId } from '../../data/types';
import { COLORS } from '../palette';
import { banner, box, cone, crenels, cyl, gable, hip, mat, ringCrenels } from './kit';

/**
 * Placeholder buildings, towers and walls built in code until the game-pack-generator props exist
 * (prompt.md §3). Sizes follow the prop table: metres, origin at the footprint's centre on the
 * ground, 1 tile = 2 m. Each returns a group; `userData.muzzle` marks where shots leave and
 * `userData.arm` a part that swings when it fires.
 */
export interface BuiltModel {
  group: THREE.Group;
  /** Muzzle height in metres. */
  muzzleY: number;
  arm?: THREE.Object3D;
  height: number;
}

const C = COLORS;

function stilts(g: THREE.Group, half: number, h: number): void {
  for (const [x, z] of [
    [-half, -half],
    [half, -half],
    [-half, half],
    [half, half],
  ] as const) {
    const leg = cyl(g, 0.13, 0.17, h, C.log, x, 0, z, 6);
    leg.rotation.z = (x > 0 ? -1 : 1) * 0.06;
    leg.rotation.x = (z > 0 ? 1 : -1) * 0.06;
  }
  // Cross braces.
  box(g, half * 2, 0.12, 0.12, C.timberDark, 0, h * 0.45, -half);
  box(g, half * 2, 0.12, 0.12, C.timberDark, 0, h * 0.45, half);
  box(g, 0.12, 0.12, half * 2, C.timberDark, -half, h * 0.45, 0);
  box(g, 0.12, 0.12, half * 2, C.timberDark, half, h * 0.45, 0);
}

function watchTower(team: THREE.Material): BuiltModel {
  const g = new THREE.Group();
  stilts(g, 0.62, 4);
  box(g, 1.9, 0.25, 1.9, C.timber, 0, 3.9);
  // Railing.
  for (const s of [-1, 1]) {
    box(g, 1.9, 0.55, 0.1, C.timberDark, 0, 4.15, s * 0.9);
    box(g, 0.1, 0.55, 1.9, C.timberDark, s * 0.9, 4.15, 0);
  }
  for (const [x, z] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]] as const) cyl(g, 0.06, 0.06, 1.0, C.log, x, 4.1, z, 5);
  hip(g, 2.4, 1.4, C.thatch, 0, 5.0);
  banner(g, team, 0, 6.2, 0, 0.9, 0.5);
  return { group: g, muzzleY: 4.6, height: 6.8 };
}

function guardTower(team: THREE.Material): BuiltModel {
  const g = new THREE.Group();
  box(g, 1.8, 0.5, 1.8, C.stoneDark, 0, 0);
  box(g, 1.55, 6.2, 1.55, C.stone, 0, 0.5);
  // Arrow slits.
  for (const y of [2.4, 4.4]) {
    box(g, 0.12, 0.6, 1.6, C.iron, 0, y, 0);
    box(g, 1.6, 0.6, 0.12, C.iron, 0, y, 0);
  }
  box(g, 1.9, 0.3, 1.9, C.timber, 0, 6.7);
  crenels(g, 1.9, 7.0, C.timberDark, 3);
  banner(g, team, 0, 7.0, 0, 1.4, 0.65);
  return { group: g, muzzleY: 6.9, height: 8.5 };
}

function keep(team: THREE.Material): BuiltModel {
  const g = new THREE.Group();
  cyl(g, 1.05, 1.25, 1.0, C.stoneDark, 0, 0, 0, 12);
  cyl(g, 0.95, 1.05, 8.5, C.stone, 0, 1, 0, 12);
  for (const y of [3, 5.5, 7.5]) box(g, 0.14, 0.6, 2.05, C.iron, 0, y, 0);
  cyl(g, 1.15, 1.0, 0.4, C.stoneLight, 0, 9.5, 0, 12);
  ringCrenels(g, 1.15, 9.9, C.stoneLight, 10);
  cone(g, 1.0, 2.2, C.slate, 0, 9.9, 0, 12);
  banner(g, team, 0.6, 11.4, 0.3, 1.3, 0.6);
  banner(g, team, -0.7, 9.9, -0.5, 1.3, 0.6);
  return { group: g, muzzleY: 9.6, height: 12.5 };
}

function pikeGarrison(team: THREE.Material): BuiltModel {
  const g = new THREE.Group();
  // A square palisade, 4 × 4 m, stakes leaning out.
  const n = 9;
  for (let i = 0; i < n; i++) {
    const o = -1.8 + (3.6 * i) / (n - 1);
    for (const [x, z, rx, rz] of [
      [o, -1.8, -0.25, 0],
      [o, 1.8, 0.25, 0],
      [-1.8, o, 0, 0.25],
      [1.8, o, 0, -0.25],
    ] as const) {
      const log = cyl(g, 0.05, 0.13, 2.4, C.log, x, 0, z, 5);
      log.rotation.set(rx, 0, rz);
    }
  }
  // Inner hut and pike racks.
  box(g, 1.8, 1.3, 1.4, C.timber, -0.4, 0, -0.4);
  gable(g, 2.1, 0.8, 1.6, C.thatch, -0.4, 1.3, -0.4, Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const p = cyl(g, 0.03, 0.03, 3.2, C.timberDark, 0.9 + i * 0.14, 0, 0.9, 4);
    p.rotation.z = 0.2;
  }
  banner(g, team, 1.2, 0, -1.2, 3.2, 0.7);
  return { group: g, muzzleY: 1.2, height: 3.2 };
}

function mangonelTower(team: THREE.Material): BuiltModel {
  const g = new THREE.Group();
  cyl(g, 1.75, 1.95, 3.0, C.stone, 0, 0, 0, 14);
  ringCrenels(g, 1.8, 3.0, C.stoneLight, 12);
  // The mangonel on top.
  box(g, 1.4, 0.3, 2.0, C.timber, 0, 3.0);
  for (const s of [-0.55, 0.55]) {
    const post = box(g, 0.18, 1.3, 0.18, C.timberDark, s, 3.3, 0.2);
    post.rotation.x = -0.15;
  }
  const arm = new THREE.Group();
  arm.position.set(0, 4.4, 0.2);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 2.6), mat(C.timberDark));
  beam.position.z = -0.6;
  beam.castShadow = true;
  arm.add(beam);
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), beam.material);
  cup.rotation.x = Math.PI;
  cup.position.z = -1.85;
  arm.add(cup);
  arm.rotation.x = 0.55;
  g.add(arm);
  banner(g, team, -1.3, 3.0, 1.0, 1.6, 0.6);
  return { group: g, muzzleY: 5.0, arm, height: 6 };
}

function scorpion(team: THREE.Material): BuiltModel {
  const g = new THREE.Group();
  box(g, 1.7, 1.6, 1.7, C.stone, 0, 0);
  box(g, 1.9, 0.25, 1.9, C.timber, 0, 1.6);
  const arm = new THREE.Group();
  arm.position.set(0, 2.2, 0);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 1.8), mat(C.timberDark));
  stock.castShadow = true;
  arm.add(stock);
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 4, 12, Math.PI), stock.material);
  bow.rotation.x = Math.PI / 2;
  bow.position.z = 0.7;
  arm.add(bow);
  g.add(arm);
  box(g, 0.3, 0.7, 0.3, C.timberDark, 0, 1.85);
  banner(g, team, 0.8, 1.85, -0.8, 1.2, 0.45);
  return { group: g, muzzleY: 2.3, arm, height: 3.5 };
}

function bombardTower(team: THREE.Material): BuiltModel {
  const g = new THREE.Group();
  cyl(g, 1.55, 1.85, 6.0, C.stoneDark, 0, 0, 0, 14);
  cyl(g, 1.7, 1.6, 0.5, C.stone, 0, 6.0, 0, 14);
  ringCrenels(g, 1.7, 6.5, C.stone, 10);
  // Soot stains.
  for (const a of [0.4, 2.2, 4.1]) box(g, 0.5, 1.6, 0.1, '#3d3a36', Math.cos(a) * 1.62, 3.5, Math.sin(a) * 1.62, -a + Math.PI / 2);
  const arm = new THREE.Group();
  arm.position.set(0, 6.9, 0);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.32, 2.0, 10), mat(C.iron));
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = 0.5;
  barrel.castShadow = true;
  arm.add(barrel);
  g.add(arm);
  banner(g, team, -1.1, 6.5, -0.8, 1.5, 0.6);
  return { group: g, muzzleY: 7.0, arm, height: 8 };
}

function palisade(): BuiltModel {
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const o = -0.85 + i * 0.34;
    cyl(g, 0.05, 0.16, 2.5, C.log, o, 0, 0, 5);
  }
  box(g, 2, 0.12, 0.1, C.timberDark, 0, 1.3, 0.16);
  return { group: g, muzzleY: 1, height: 2.5 };
}

function stoneWall(): BuiltModel {
  const g = new THREE.Group();
  box(g, 2.02, 3.4, 1.1, C.stone, 0, 0);
  box(g, 2.1, 0.25, 1.2, C.stoneLight, 0, 3.4);
  for (const x of [-0.75, 0, 0.75]) box(g, 0.45, 0.45, 1.2, C.stoneLight, x, 3.65);
  return { group: g, muzzleY: 3, height: 4.1 };
}

function hall(g: THREE.Group, w: number, d: number, h: number, wall: string, roof: string, roofH: number, y = 0): void {
  box(g, w, h, d, wall, 0, y);
  // Timber framing.
  if (wall === C.plaster) {
    for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) box(g, 0.12, h, d + 0.04, C.timberDark, x, y);
    box(g, w + 0.04, 0.12, d + 0.04, C.timberDark, 0, y + h * 0.5);
  }
  gable(g, w + 0.5, roofH, d + 0.4, roof, 0, y + h, 0, Math.PI / 2);
}

function townCenter(team: THREE.Material, age: AgeIndex): BuiltModel {
  const g = new THREE.Group();
  if (age === 0) {
    hall(g, 4.4, 3.4, 2.2, C.timber, C.thatch, 1.9);
    box(g, 1.2, 1.6, 0.2, C.timberDark, 0, 0, 1.75);
    // Fenced yard.
    for (let i = 0; i < 8; i++) cyl(g, 0.06, 0.08, 0.9, C.log, -2.8 + i * 0.8, 0, 2.7, 5);
    box(g, 5.8, 0.08, 0.08, C.timberDark, 0, 0.6, 2.7);
    banner(g, team, 1.1, 0, 1.9, 2.4, 0.6);
    return { group: g, muzzleY: 3, height: 4.6 };
  }
  if (age === 1) {
    box(g, 5, 0.6, 4, C.stoneDark, 0, 0);
    hall(g, 4.6, 3.6, 2.4, C.plaster, C.thatchDark, 2.0, 0.6);
    // Bell tower.
    box(g, 1.2, 4.6, 1.2, C.timber, 2.0, 0.6, -1.4);
    hip(g, 1.6, 1.2, C.roofTile, 2.0, 5.2, -1.4);
    banner(g, team, -1.6, 0.6, 2.0, 2.6, 0.7);
    return { group: g, muzzleY: 4, height: 6.4 };
  }
  if (age === 2) {
    box(g, 5.2, 3.2, 4.2, C.stone, 0, 0);
    gable(g, 5.6, 2.2, 4.6, C.roofTile, 0, 3.2, 0, Math.PI / 2);
    cyl(g, 0.9, 1.0, 6.5, C.stoneLight, -2.0, 0, -1.6, 10);
    ringCrenels(g, 1.0, 6.5, C.stoneLight, 8);
    cone(g, 0.95, 1.6, C.slate, -2.0, 6.5, -1.6, 10);
    banner(g, team, 2.2, 3.2, 1.8, 2.0, 0.7);
    banner(g, team, -2.0, 8.1, -1.6, 1.2, 0.6);
    return { group: g, muzzleY: 5, height: 9 };
  }
  box(g, 5.6, 0.6, 4.6, C.stoneDark, 0, 0);
  box(g, 5.2, 3.8, 4.2, C.stoneLight, 0, 0.6);
  gable(g, 5.6, 2.4, 4.6, C.slate, 0, 4.4, 0, Math.PI / 2);
  box(g, 1.6, 7.0, 1.6, C.stoneLight, 0, 0.6, -1.4);
  cone(g, 1.1, 3.8, C.slate, 0, 7.6, -1.4, 4).rotation.y = Math.PI / 4;
  for (const x of [-2.3, 2.3]) cyl(g, 0.5, 0.55, 5.0, C.stone, x, 0.6, 1.9, 8);
  banner(g, team, -2.3, 5.6, 1.9, 1.3, 0.6);
  banner(g, team, 2.3, 5.6, 1.9, 1.3, 0.6);
  banner(g, team, 0, 11.4, -1.4, 1.2, 0.6);
  return { group: g, muzzleY: 5, height: 12.5 };
}

function barracks(team: THREE.Material): BuiltModel {
  const g = new THREE.Group();
  box(g, 3.6, 0.5, 2.8, C.stoneDark, 0, 0, -0.3);
  hall(g, 3.4, 2.6, 1.8, C.timber, C.thatchDark, 1.4, 0.5);
  // Weapon rack and dummy.
  box(g, 1.4, 0.1, 0.1, C.timberDark, -0.6, 0.9, 1.6);
  for (let i = 0; i < 4; i++) cyl(g, 0.03, 0.03, 1.4, C.iron, -1.1 + i * 0.3, 0.2, 1.62, 4);
  cyl(g, 0.08, 0.08, 1.3, C.log, 1.2, 0, 1.4, 5);
  box(g, 0.7, 0.1, 0.1, C.log, 1.2, 1.0, 1.4);
  banner(g, team, 1.5, 0.5, -1.4, 2.2, 0.6);
  return { group: g, muzzleY: 2, height: 4.5 };
}

function archeryRange(team: THREE.Material): BuiltModel {
  const g = new THREE.Group();
  // Open hall: posts and a roof.
  for (const [x, z] of [[-1.5, -1.2], [1.5, -1.2], [-1.5, 0.4], [1.5, 0.4]] as const) cyl(g, 0.1, 0.12, 2.0, C.log, x, 0, z, 6);
  box(g, 3.2, 1.6, 0.2, C.timber, 0, 0, -1.25);
  gable(g, 3.6, 1.3, 2.2, C.thatch, 0, 2.0, -0.4, Math.PI / 2);
  // Straw targets.
  for (const x of [-1, 0.2, 1.3]) {
    const t = cyl(g, 0.42, 0.42, 0.18, C.wheat, x, 0.45, 1.5, 12);
    t.rotation.x = Math.PI / 2;
  }
  banner(g, team, -1.5, 2.0, 0.4, 1.2, 0.5);
  return { group: g, muzzleY: 2, height: 4 };
}

function stable(team: THREE.Material): BuiltModel {
  const g = new THREE.Group();
  box(g, 3.6, 1.8, 2.2, C.timber, 0, 0, -0.6);
  gable(g, 4.0, 1.2, 2.6, C.thatchDark, 0, 1.8, -0.6, Math.PI / 2);
  // Stall dividers and fence.
  for (const x of [-1.2, 0, 1.2]) box(g, 0.1, 1.2, 1.0, C.timberDark, x, 0, 0.9);
  for (let i = 0; i < 6; i++) cyl(g, 0.05, 0.06, 0.9, C.log, -1.7 + i * 0.68, 0, 1.75, 5);
  box(g, 3.6, 0.07, 0.07, C.timberDark, 0, 0.7, 1.75);
  box(g, 0.6, 0.5, 0.4, C.wheat, 1.3, 0, 1.1);
  banner(g, team, -1.7, 1.8, -1.7, 1.2, 0.5);
  return { group: g, muzzleY: 2, height: 3.6 };
}

function blacksmith(team: THREE.Material): BuiltModel {
  const g = new THREE.Group();
  box(g, 3.2, 2.0, 2.6, C.stone, 0, 0, -0.3);
  gable(g, 3.6, 1.3, 3.0, C.roofTile, 0, 2.0, -0.3, Math.PI / 2);
  cyl(g, 0.3, 0.35, 4.2, C.stoneDark, 1.2, 0, -1.2, 8);
  box(g, 0.6, 0.5, 0.35, C.iron, -0.6, 0, 1.4);
  box(g, 0.7, 0.6, 0.6, '#c8501e', 0.6, 0, 1.3);
  banner(g, team, -1.5, 2.0, 1.0, 0.8, 0.45);
  return { group: g, muzzleY: 2, height: 4.4 };
}

function castle(team: THREE.Material): BuiltModel {
  const g = new THREE.Group();
  const s = 3.4;
  // Curtain walls.
  for (const [x, z, w, d] of [[0, -s, 2 * s, 0.9], [0, s, 2 * s, 0.9], [-s, 0, 0.9, 2 * s], [s, 0, 0.9, 2 * s]] as const) {
    box(g, w, 4.2, d, C.stone, x, 0, z);
  }
  crenels(g, 2 * s + 0.9, 4.2, C.stoneLight, 6);
  // Corner towers.
  for (const [x, z] of [[-s, -s], [s, -s], [-s, s], [s, s]] as const) {
    cyl(g, 1.1, 1.2, 6.5, C.stoneLight, x, 0, z, 10);
    ringCrenels(g, 1.15, 6.5, C.stone, 8);
    banner(g, team, x, 6.8, z, 1.4, 0.6);
  }
  // Keep.
  box(g, 3.2, 8.5, 3.2, C.stoneLight, 0, 0, -0.3);
  crenels(g, 3.4, 8.5, C.stone, 3);
  banner(g, team, 0, 8.9, -0.3, 2.2, 0.9);
  // Gate.
  box(g, 1.6, 2.6, 0.3, C.timberDark, 0, 0, s + 0.4);
  return { group: g, muzzleY: 7, height: 12 };
}

function farm(): BuiltModel {
  const g = new THREE.Group();
  box(g, 3.8, 0.06, 3.8, C.field, 0, 0);
  for (let i = 0; i < 7; i++) box(g, 3.6, 0.2, 0.22, C.wheat, 0, 0.05, -1.6 + i * 0.53);
  for (const [x, z] of [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]] as const) cyl(g, 0.05, 0.06, 0.8, C.log, x, 0, z, 5);
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = false;
  });
  return { group: g, muzzleY: 0.5, height: 0.8 };
}

export function buildPlaceholder(type: StructureId, team: THREE.Material, age: AgeIndex): BuiltModel {
  switch (type) {
    case 'town_center':
      return townCenter(team, age);
    case 'watch_tower':
      return watchTower(team);
    case 'guard_tower':
      return guardTower(team);
    case 'keep':
      return keep(team);
    case 'pike_garrison':
      return pikeGarrison(team);
    case 'mangonel_tower':
      return mangonelTower(team);
    case 'scorpion':
      return scorpion(team);
    case 'bombard_tower':
      return bombardTower(team);
    case 'palisade':
      return palisade();
    case 'stone_wall':
      return stoneWall();
    case 'barracks':
      return barracks(team);
    case 'archery_range':
      return archeryRange(team);
    case 'stable':
      return stable(team);
    case 'blacksmith':
      return blacksmith(team);
    case 'castle':
      return castle(team);
    case 'farm':
      return farm();
  }
}

/** Rubble left by a destroyed structure, footprint `w`×`h` tiles. */
export function rubble(w: number, h: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const n = 6 + w * h * 3;
  let r = seed;
  const rnd = (): number => {
    r = (r * 16807) % 2147483647;
    return r / 2147483647;
  };
  for (let i = 0; i < n; i++) {
    const sx = 0.3 + rnd() * 0.7;
    const m = box(g, sx, 0.2 + rnd() * 0.5, sx * (0.6 + rnd()), rnd() < 0.3 ? COLORS.timberDark : COLORS.rubble, (rnd() - 0.5) * w * 1.8, 0, (rnd() - 0.5) * h * 1.8, rnd() * 3);
    m.rotation.z = (rnd() - 0.5) * 0.6;
  }
  return g;
}
