import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { UNITS } from '../data/units';
import type { Side, UnitId } from '../data/types';
import type { Unit } from '../sim/types';
import { TILE } from './camera';
import { box, cyl, mat } from './models/kit';
import { CLIP_NAMES, unitLook, type ClipPurpose, type UnitLook } from './models/catalog';
import { loaded, teamMask } from './models/library';
import { recolored, recoloredBlue, recoloredMask } from './models/recolor';

/** The muted red the sheet-painted units use for the attacker (matches the sheets' muted blue). */
export const TEAM_RED_PAINTED = '#8f3528';
import { COLORS, TEAM } from './palette';

/**
 * One unit on screen: a cloned rigged GLB with its own AnimationMixer (plan §3 perf notes: shared
 * geometry, one mixer per unit, off-screen units don't animate). Team colour is a palette-cell
 * swap (Heerschar's recolor.ts, cell 17 = column 1, row 2 of 8). Riders sit on a code-built horse
 * until a horse GLB exists; the ram is built in code.
 */
const TEAM_CELL: [number, number] = [1, 2];

const templateHeight = new Map<string, number>();

function measuredHeight(path: string, obj: THREE.Object3D): number {
  let h = templateHeight.get(path);
  if (h === undefined) {
    const box = new THREE.Box3().setFromObject(obj);
    h = Math.max(0.1, box.max.y - box.min.y);
    templateHeight.set(path, h);
  }
  return h;
}

const teamMats = new Map<string, THREE.Material>();

/** The model's materials with the team cell repainted (shared per source material and side). */
function teamMaterial(src: THREE.Material, side: Side, key: string): THREE.Material {
  const k = `${key}:${src.uuid}:${side}`;
  let m = teamMats.get(k);
  if (m) return m;
  const s = src as THREE.MeshStandardMaterial;
  if ((src as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
    // Unlit and hand-painted (KHR_materials_unlit): the light is in the paint. Blue is the colour it
    // is painted in, so only the attacker is recoloured, by hue.
    // With a team mask next to the GLB (`unit_<id>.mask.png`) only the masked pixels change; without one, every clearly blue pixel.
    const mask = teamMask(key);
    const map =
      s.map && side === 'att'
        ? mask
          ? recoloredMask(s.map, mask, TEAM_RED_PAINTED, `${key}:${s.map.uuid}:${side}`)
          : recoloredBlue(s.map, TEAM_RED_PAINTED, `${key}:${s.map.uuid}:${side}`)
        : s.map;
    m = new THREE.MeshBasicMaterial({ map, color: 0xffffff, transparent: s.transparent, alphaTest: s.alphaTest });
    teamMats.set(k, m);
    return m;
  }
  const map = s.map ? recolored(s.map, [{ cell: TEAM_CELL, rows: 8, color: TEAM[side] }], `${key}:${s.map.uuid}:${side}`) : null;
  // Lambert reads closer to the painted pre-rendered look and is cheaper than PBR.
  m = new THREE.MeshLambertMaterial({ map, color: map ? 0xffffff : s.color, transparent: s.transparent, alphaTest: s.alphaTest });
  teamMats.set(k, m);
  return m;
}

function findClip(clips: THREE.AnimationClip[], purpose: ClipPurpose): THREE.AnimationClip | null {
  for (const name of CLIP_NAMES[purpose]) {
    const c = clips.find((x) => x.name === name);
    if (c) return c;
  }
  return null;
}

interface Horse {
  group: THREE.Group;
  legs: THREE.Object3D[];
  head: THREE.Object3D;
}

function buildHorse(side: Side, dark: boolean): Horse {
  const g = new THREE.Group();
  const coat = dark ? '#4a3324' : '#8a6038';
  const body = box(g, 0.55, 0.62, 1.55, coat, 0, 0.92, 0);
  body.castShadow = true;
  // Caparison in the team colour.
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 1.2), mat(TEAM[side]));
  cloth.position.set(0, 1.12, 0);
  cloth.castShadow = true;
  g.add(cloth);
  const neck = box(g, 0.28, 0.75, 0.32, coat, 0, 1.25, 0.72);
  neck.rotation.x = 0.55;
  const head = new THREE.Group();
  head.position.set(0, 1.78, 0.98);
  box(head, 0.24, 0.26, 0.6, coat, 0, -0.13, 0.15);
  box(head, 0.06, 0.18, 0.08, coat, 0.08, 0.1, -0.05);
  box(head, 0.06, 0.18, 0.08, coat, -0.08, 0.1, -0.05);
  g.add(head);
  const tail = box(g, 0.1, 0.55, 0.1, '#2b2018', 0, 0.62, -0.82);
  tail.rotation.x = -0.4;
  const legs: THREE.Object3D[] = [];
  for (const [x, z] of [[-0.18, 0.6], [0.18, 0.6], [-0.18, -0.6], [0.18, -0.6]] as const) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.95, z);
    const leg = cyl(pivot, 0.06, 0.08, 0.95, coat, 0, -0.95, 0, 5);
    leg.castShadow = true;
    g.add(pivot);
    legs.push(pivot);
  }
  return { group: g, legs, head };
}

function buildRam(side: Side): { group: THREE.Group; log: THREE.Object3D; wheels: THREE.Object3D[] } {
  const g = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  for (const [x, z] of [[-0.75, 0.9], [0.75, 0.9], [-0.75, -0.9], [0.75, -0.9]] as const) {
    const w = cyl(g, 0.38, 0.38, 0.16, COLORS.timberDark, x, 0.38, z, 10);
    w.position.y = 0.38;
    w.rotation.z = Math.PI / 2;
    wheels.push(w);
  }
  box(g, 1.3, 0.18, 2.6, COLORS.timber, 0, 0.5, 0);
  // Roof frame covered in hides; the hides carry the team colour.
  for (const s of [-1, 1]) {
    const side_ = box(g, 0.12, 1.5, 2.7, COLORS.timberDark, s * 0.45, 0.65, 0);
    side_.rotation.z = -s * 0.42;
  }
  const hide = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.1, 2.5), mat(TEAM[side]));
  hide.position.set(0, 1.95, 0);
  hide.castShadow = true;
  g.add(hide);
  const log = new THREE.Group();
  log.position.set(0, 1.0, 0);
  const l = cyl(log, 0.17, 0.2, 2.9, COLORS.log, 0, -1.45, 0, 8);
  l.rotation.x = Math.PI / 2;
  l.position.set(0, 0, 0.3);
  box(log, 0.42, 0.42, 0.3, COLORS.iron, 0, -0.21, 1.75);
  g.add(log);
  return { group: g, log, wheels };
}

export class UnitView {
  readonly root = new THREE.Group();
  readonly type: UnitId;
  readonly side: Side;
  private readonly look: UnitLook;
  private model: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private clips: THREE.AnimationClip[] = [];
  private actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private oneShot: THREE.AnimationAction | null = null;
  private horse: Horse | null = null;
  private ram: ReturnType<typeof buildRam> | null = null;
  private gait = 0;
  private swingT = -1;
  private dead = false;
  /** Height of the HP bar above the ground (metres). */
  readonly barHeight: number;
  /** Projectiles leave from here (metres above ground). */
  readonly muzzleHeight: number;
  private readonly baseY: number;

  constructor(u: Unit) {
    this.type = u.type;
    this.side = u.side;
    this.look = unitLook(u.type);
    const look = this.look;
    let riderY = 0;
    if (look.mount === 'horse') {
      this.horse = buildHorse(u.side, u.type === 'knight');
      this.root.add(this.horse.group);
      riderY = 0.95;
    }
    if (look.mount === 'ram') {
      this.ram = buildRam(u.side);
      this.root.add(this.ram.group);
    }
    if (look.model) this.buildModel(look, u.side, riderY);
    this.barHeight = (look.mount === 'ram' ? 2.6 : look.height + riderY) + 0.35;
    this.muzzleHeight = riderY + look.height * 0.7;
    this.baseY = 0;
    this.root.position.set(u.x * TILE, 0, u.y * TILE);
  }

  private buildModel(look: UnitLook, side: Side, riderY: number): void {
    const gltf = loaded(look.model!);
    if (!gltf) return;
    const model = cloneSkinned(gltf.scene);
    const key = look.model!;
    const h = measuredHeight(key, gltf.scene);
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = false;
      m.frustumCulled = false;
      m.material = Array.isArray(m.material) ? m.material.map((x) => teamMaterial(x, side, key)) : teamMaterial(m.material, side, key);
    });
    for (const w of look.weapons) {
      const wg = loaded(w.path);
      const bone = model.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(w.bone));
      if (!wg || !bone) continue;
      const prop = wg.scene.clone();
      prop.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.material = teamMaterial(m.material as THREE.Material, side, w.path);
      });
      bone.add(prop);
    }
    const scale = look.height / h;
    model.scale.setScalar(scale);
    model.position.y = riderY;
    this.root.add(model);
    this.model = model;
    this.clips = gltf.animations;
    this.mixer = new THREE.AnimationMixer(model);
    this.play(this.horse ? 'rideIdle' : 'idle');
  }

  private action(purpose: ClipPurpose): THREE.AnimationAction | null {
    if (!this.mixer) return null;
    const clip = findClip(this.clips, purpose);
    if (!clip) return null;
    let a = this.actions.get(clip.name);
    if (!a) {
      a = this.mixer.clipAction(clip);
      this.actions.set(clip.name, a);
    }
    return a;
  }

  private play(purpose: ClipPurpose, speed = 1): void {
    const a = this.action(purpose);
    if (!a) return;
    a.timeScale = speed;
    if (a === this.current) return;
    a.reset();
    a.setLoop(THREE.LoopRepeat, Infinity);
    a.play();
    if (this.current) a.crossFadeFrom(this.current, 0.18, false);
    this.current = a;
  }

  /** The unit just started an attack: play the strike once, timed to the windup. */
  swing(windup: number): void {
    this.swingT = 0;
    if (this.ram) return;
    const def = UNITS[this.type];
    const kind: ClipPurpose = this.horse
      ? 'rideAttack'
      : def.attack.projectile === 'arrow'
        ? 'bow'
        : def.attack.projectile === 'bolt'
          ? 'crossbow'
          : def.attack.projectile === 'axe' || def.attack.projectile === 'javelin'
            ? 'throw'
            : this.type === 'villager'
              ? 'melee'
              : 'melee';
    const a = this.action(kind);
    if (!a) return;
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = false;
    // The clip's peak should land about when the sim resolves the blow.
    a.timeScale = Math.max(0.6, Math.min(2.2, (a.getClip().duration * 0.5) / Math.max(0.2, windup)));
    a.play();
    if (this.current && this.current !== a) a.crossFadeFrom(this.current, 0.08, false);
    this.oneShot = a;
    this.current = a;
  }

  /** Per frame: place, face and animate from the sim state (interpolated by `alpha`). */
  update(u: Unit, alpha: number, dt: number, onScreen: boolean): void {
    const x = (u.px + (u.x - u.px) * alpha) * TILE;
    const z = (u.py + (u.y - u.py) * alpha) * TILE;
    const moved = Math.hypot(u.x - u.px, u.y - u.py);
    this.root.position.set(x, this.baseY, z);
    // Turn smoothly toward the sim facing (sim angle is in the x/y tile plane; model faces +z).
    const want = Math.PI / 2 - u.facing;
    let d = want - this.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.root.rotation.y += d * Math.min(1, dt * 12);

    if (u.state === 'dead') {
      if (!this.dead) {
        this.dead = true;
        if (this.mixer) {
          const a = this.action('die');
          if (a) {
            a.reset();
            a.setLoop(THREE.LoopOnce, 1);
            a.clampWhenFinished = true;
            a.play();
            if (this.current && this.current !== a) a.crossFadeFrom(this.current, 0.1, false);
            this.current = a;
          }
        }
      }
      if (this.horse) {
        this.horse.group.rotation.z = Math.min(Math.PI / 2, this.horse.group.rotation.z + dt * 3);
        this.horse.group.position.y = Math.max(-0.2, this.horse.group.position.y - dt * 0.5);
      }
      if (this.ram) this.ram.group.rotation.z = Math.min(0.3, this.ram.group.rotation.z + dt);
      // Corpses sink away before they are removed.
      if (u.deadFor > 5.5) this.root.position.y = -Math.min(1.5, (u.deadFor - 5.5) * 0.6);
      if (onScreen) this.mixer?.update(dt);
      return;
    }

    const moving = moved > 0.002 && (u.state === 'move' || u.state === 'return' || u.state === 'gather' || u.state === 'repair' || u.state === 'idle');
    const speed = moved / Math.max(1e-4, dt);
    if (this.oneShot && this.oneShot.isRunning()) {
      // Let the strike finish.
    } else {
      this.oneShot = null;
      if (moving) {
        const cav = !!this.horse;
        if (cav) this.play('rideIdle');
        else if (u.state === 'return' && u.carrying > 0) this.play('carry');
        else this.play(UNITS[u.type].speed > 1.2 ? 'run' : 'walk', THREE.MathUtils.clamp(speed * 0.0, 0.8, 1.4));
      } else if (u.state === 'gather' || u.state === 'repair') {
        this.play(u.state === 'repair' ? 'build' : u.carryType === 'wood' ? 'chop' : u.carryType === 'food' ? 'forage' : 'mine');
      } else {
        this.play(this.horse ? 'rideIdle' : 'idle');
      }
    }
    if (this.horse) {
      this.gait += dt * (moving ? 9 : 0);
      const swing = moving ? Math.sin(this.gait) * 0.55 : 0;
      this.horse.legs.forEach((leg, i) => (leg.rotation.x = (i % 3 === 0 ? 1 : -1) * swing));
      this.horse.head.rotation.x = moving ? Math.sin(this.gait * 2) * 0.06 : Math.sin(performance.now() / 900) * 0.04;
      if (this.model) this.model.position.y = 0.95 + (moving ? Math.abs(Math.sin(this.gait)) * 0.06 : 0);
    }
    if (this.ram) {
      if (moving) for (const w of this.ram.wheels) w.rotation.x += dt * 2;
      if (this.swingT >= 0) {
        this.swingT += dt;
        const t = this.swingT;
        this.ram.log.position.z = t < 0.5 ? -t * 0.8 : Math.max(0, -0.4 + (t - 0.5) * 4);
        if (t > 0.8) this.swingT = -1;
      }
    }
    if (onScreen) this.mixer?.update(dt);
  }

  dispose(): void {
    this.mixer?.stopAllAction();
    if (this.model) this.mixer?.uncacheRoot(this.model);
    this.root.removeFromParent();
  }
}
