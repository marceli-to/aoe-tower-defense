import * as THREE from 'three';
import { STRUCTURES } from '../data/structures';
import type { MapDef } from '../data/schema';
import type { AgeIndex, StructureId } from '../data/types';
import { unitStats, structureStats } from '../sim/stats';
import type { GameEvent, GameState, ResourceSite, Structure, Unit } from '../sim/types';
import { IsoCamera, TILE } from './camera';
import { buildDecor, ResourceView, type Decor } from './decor';
import { Effects, ProjectileView } from './fx';
import { rubble } from './models/buildings';
import { banner, teamMaterial } from './models/kit';
import { Overlay } from './overlay';
import { COLORS, TEAM } from './palette';
import { Post } from './post';
import { BuildGhost, rangeRing, StructureView } from './structureView';
import { createTerrain, type Terrain } from './terrain';
import { UnitView } from './unitView';

export interface Selection {
  units: ReadonlySet<number>;
  structure: number | null;
  /** An enemy (or resource) looked at: shown, not commanded. */
  enemy: number | null;
}

export interface Ghost {
  type: StructureId;
  x: number;
  y: number;
  ok: boolean;
}

/**
 * The battlefield renderer: scene, isometric camera, terrain, decor, units, structures, projectiles
 * and effects, plus the 2D overlay (HP bars, floating numbers, the selection box). It only reads
 * the sim state; input lives in `input/` and the game controller.
 */
export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly cam: IsoCamera;
  readonly overlay: Overlay;
  private readonly post: Post;
  private readonly sun: THREE.DirectionalLight;
  private readonly terrain: Terrain;
  private readonly resources = new ResourceView();
  private readonly decor: Decor;
  private readonly projectiles = new ProjectileView();
  private readonly fx = new Effects();
  private readonly units = new Map<number, UnitView>();
  private readonly structures = new Map<number, StructureView>();
  private readonly rubbles: { group: THREE.Group; age: number }[] = [];
  private readonly ghost = new BuildGhost();
  private readonly rings: THREE.Mesh[] = [];
  private readonly ringGeo = new THREE.RingGeometry(0.82, 1, 32).rotateX(-Math.PI / 2);
  private readonly ringMat = new THREE.MeshBasicMaterial({ color: COLORS.select, transparent: true, opacity: 0.9, depthWrite: false });
  private readonly ringEnemyMat = new THREE.MeshBasicMaterial({ color: COLORS.selectEnemy, transparent: true, opacity: 0.9, depthWrite: false });
  private readonly towerRange = rangeRing();
  private readonly rally = new THREE.Group();
  private time = 0;
  private pixelMode = false;
  private width = 1;
  private height = 1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    overlayCanvas: HTMLCanvasElement,
    map: MapDef,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.background = new THREE.Color('#14110c');
    this.cam = new IsoCamera(map.size[0], map.size[1]);
    this.overlay = new Overlay(overlayCanvas, this.cam);

    // Warm sun from the top left of the screen (world -x), soft shadows; sky / ground fill.
    this.scene.add(new THREE.HemisphereLight('#dfe6ff', '#6b5a3c', 1.35));
    this.sun = new THREE.DirectionalLight('#fff1d6', 2.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -42;
    sc.right = 42;
    sc.top = 42;
    sc.bottom = -42;
    sc.near = 1;
    sc.far = 200;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target);

    this.terrain = createTerrain(map, this.renderer);
    this.scene.add(this.terrain.mesh);
    this.decor = buildDecor(map);
    this.scene.add(this.decor.group);
    this.scene.add(this.resources.root, this.projectiles.root, this.fx.root, this.ghost.root, this.towerRange, this.rally);
    this.towerRange.visible = false;
    banner(this.rally, teamMaterial(TEAM.def), 0, 0, 0, 1.6, 0.6);
    this.rally.visible = false;
    this.post = new Post(this.renderer, this.scene, this.cam.camera);
    // Start looking at the Town Center.
    this.cam.lookAt((map.townCenter.x + 1.5) * TILE, (map.townCenter.y - 3) * TILE);
  }

  resize(w: number, h: number): void {
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.post.setSize(w, h);
    this.cam.setSize(w, h);
    this.overlay.resize(w, h);
    this.applyPixelRatio();
  }

  /** Pixel mode (plan §3): render at 0.75× and upscale nearest-neighbour. */
  setPixelMode(on: boolean): void {
    this.pixelMode = on;
    this.canvas.style.imageRendering = on ? 'pixelated' : 'auto';
    this.applyPixelRatio();
  }

  private applyPixelRatio(): void {
    const r = this.pixelMode ? 0.75 : Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(r);
    this.renderer.setSize(this.width, this.height, false);
    this.post.setPixelRatio(r);
    this.post.setSize(this.width, this.height);
  }

  /** Effects and sounds for what happened in the last ticks. */
  handleEvents(s: GameState, events: readonly GameEvent[]): void {
    for (const e of events) {
      switch (e.kind) {
        case 'swing': {
          if (e.unit < 0) {
            this.structures.get(-e.unit)?.fired();
            break;
          }
          const u = s.units.find((x) => x.id === e.unit);
          const v = this.units.get(e.unit);
          if (u && v) v.swing(unitStats(s, u.side, u.type).windup);
          break;
        }
        case 'shot':
          if (e.source < 0) {
            const sv = this.structures.get(-e.source);
            sv?.fired();
            if (e.projectile === 'cannonball' && sv) this.fx.muzzle(sv.root.position.x, sv.muzzleY, sv.root.position.z);
          }
          break;
        case 'hit':
          if (e.targetKind === 'unit') this.fx.hit(e.x, e.y, e.damageType !== 'pierce');
          this.overlay.damage(e.x, e.y, e.damage, e.targetKind === 'structure');
          break;
        case 'splash':
          this.fx.splash(e.x, e.y, e.radius);
          break;
        case 'death':
          this.fx.death(e.x, e.y);
          break;
        case 'treeFelled':
          this.decor.remove(e.decor);
          this.fx.death(e.x + 0.5, e.y + 0.5);
          break;
        case 'bounty':
          this.overlay.bounty(e.x, e.y, e.gold);
          break;
        case 'destroyed': {
          const v = this.structures.get(e.structure);
          v?.dispose();
          this.structures.delete(e.structure);
          if (e.type !== 'farm') {
            this.fx.collapse(e.x, e.y, e.w, e.h);
            const r = rubble(e.w, e.h, e.structure * 7919 + 1);
            r.position.set((e.x + e.w / 2) * TILE, 0, (e.y + e.h / 2) * TILE);
            this.scene.add(r);
            this.rubbles.push({ group: r, age: 0 });
            this.cam.shake(0.25 + e.w * 0.1, 0.4);
          }
          break;
        }
        case 'built': {
          const b = s.structures.find((x) => x.id === e.structure);
          if (b) this.fx.built(b.x, b.y, b.w, b.h);
          break;
        }
        default:
          break;
      }
    }
  }

  private syncUnits(s: GameState, alpha: number, dt: number): void {
    const seen = new Set<number>();
    for (const u of s.units) {
      seen.add(u.id);
      let v = this.units.get(u.id);
      if (!v) {
        v = new UnitView(u);
        this.units.set(u.id, v);
        this.scene.add(v.root);
      }
      const onScreen = this.cam.visible(u.x * TILE, 1, u.y * TILE, 0.2);
      v.root.visible = onScreen;
      v.update(u, alpha, dt, onScreen);
    }
    for (const [id, v] of this.units) {
      if (!seen.has(id)) {
        v.dispose();
        this.units.delete(id);
      }
    }
  }

  private syncStructures(s: GameState, dt: number): void {
    for (const b of s.structures) {
      if (b.destroyed) continue;
      let v = this.structures.get(b.id);
      if (!v) {
        v = new StructureView(b, s.def.age);
        this.structures.set(b.id, v);
        this.scene.add(v.root);
      }
      v.update(b, s.def.age as AgeIndex, dt, this.time);
    }
  }

  private syncSelection(s: GameState, sel: Selection, alpha: number): void {
    let n = 0;
    const ring = (x: number, z: number, r: number, enemy: boolean): void => {
      let m = this.rings[n];
      if (!m) {
        m = new THREE.Mesh(this.ringGeo, this.ringMat);
        m.renderOrder = 3;
        this.rings.push(m);
        this.scene.add(m);
      }
      m.material = enemy ? this.ringEnemyMat : this.ringMat;
      m.visible = true;
      m.position.set(x, 0.05, z);
      m.scale.set(r, 1, r * 0.8);
      n++;
    };
    const unitRing = (u: Unit, enemy: boolean): void => {
      const x = (u.px + (u.x - u.px) * alpha) * TILE;
      const z = (u.py + (u.y - u.py) * alpha) * TILE;
      ring(x, z, u.radius * TILE * 1.25 + 0.15, enemy);
    };
    for (const id of sel.units) {
      const u = s.units.find((x) => x.id === id);
      if (u && u.state !== 'dead') unitRing(u, false);
    }
    if (sel.enemy) {
      const u = s.units.find((x) => x.id === sel.enemy);
      if (u && u.state !== 'dead') unitRing(u, true);
    }
    this.towerRange.visible = false;
    this.rally.visible = false;
    if (sel.structure) {
      const b = s.structures.find((x) => x.id === sel.structure && !x.destroyed);
      if (b) {
        ring((b.x + b.w / 2) * TILE, (b.y + b.h / 2) * TILE, Math.max(b.w, b.h) * TILE * 0.75, false);
        const st = structureStats(s, b.type);
        if (st.range > 0 && STRUCTURES[b.type].kind !== 'production') {
          const r = (st.range + Math.max(b.w, b.h) / 2) * TILE;
          this.towerRange.visible = true;
          this.towerRange.position.set((b.x + b.w / 2) * TILE, 0.06, (b.y + b.h / 2) * TILE);
          this.towerRange.scale.set(r, 1, r);
        }
        if (b.rallyX >= 0) {
          this.rally.visible = true;
          this.rally.position.set(b.rallyX * TILE, 0, b.rallyY * TILE);
        }
      }
    }
    for (let i = n; i < this.rings.length; i++) this.rings[i]!.visible = false;
  }

  setGhost(g: Ghost | null, s: GameState): void {
    if (!g) return this.ghost.hide();
    const def = STRUCTURES[g.type];
    const range = def.attack && def.kind !== 'production' ? structureStats(s, g.type).range : 0;
    this.ghost.show(g.type, s.def.age, def.size[0], def.size[1], g.x, g.y, g.ok, range);
  }

  render(s: GameState, sel: Selection, hover: number | null, alpha: number, dt: number, showNumbers: boolean): void {
    this.time += dt;
    this.cam.update(dt);
    // Shadows follow the view.
    const t = this.cam.target;
    this.sun.position.set(t.x - 55, 70, t.z - 12);
    this.sun.target.position.copy(t);
    this.terrain.update(this.time);
    this.resources.sync(s.sites);
    this.syncStructures(s, dt);
    this.syncUnits(s, alpha, dt);
    this.projectiles.sync(s.projectiles, alpha, this.time);
    this.fx.update(dt);
    this.syncSelection(s, sel, alpha);
    for (const r of this.rubbles) {
      r.age += dt;
      if (r.age > 25) r.group.position.y = -(r.age - 25) * 0.2;
    }
    while (this.rubbles.length && this.rubbles[0]!.age > 30) this.rubbles.shift()!.group.removeFromParent();
    this.post.render();
    this.overlay.draw(s, sel, hover, alpha, dt, (u) => this.units.get(u)?.barHeight ?? 2.2, (b) => this.structures.get(b)?.height ?? 4, showNumbers);
  }

  /** The unit under the mouse (screen-space circle test, plan §3). */
  pickUnit(s: GameState, mx: number, my: number): Unit | null {
    let best: Unit | null = null;
    let bestD = Infinity;
    const p = new THREE.Vector3();
    const v = new THREE.Vector2();
    for (const u of s.units) {
      if (u.state === 'dead') continue;
      const view = this.units.get(u.id);
      const h = view ? view.barHeight * 0.45 : 0.9;
      p.set(u.x * TILE, h, u.y * TILE);
      this.cam.toScreen(p, v);
      const r = Math.max(14, (u.radius * TILE) / this.cam.metresPerPx() + 6);
      const d = Math.hypot(v.x - mx, v.y - my);
      if (d < r && d < bestD) {
        best = u;
        bestD = d;
      }
    }
    return best;
  }

  /** The resource under the mouse: trees and piles are tested on screen, around their middle. */
  pickSite(s: GameState, mx: number, my: number): ResourceSite | null {
    let best: ResourceSite | null = null;
    let bestD = Infinity;
    const p = new THREE.Vector3();
    const v = new THREE.Vector2();
    for (const site of s.sites) {
      if (site.amount <= 0 || site.type === 'farm') continue;
      const tree = site.decor !== undefined;
      p.set((site.x + 0.5) * TILE, tree ? 1.8 : 0.4, (site.y + 0.5) * TILE);
      this.cam.toScreen(p, v);
      const r = (tree ? 1.2 : 1.1) / this.cam.metresPerPx();
      const d = Math.hypot(v.x - mx, (v.y - my) * (tree ? 0.6 : 1));
      if (d < r && d < bestD) {
        best = site;
        bestD = d;
      }
    }
    return best;
  }

  /** Tile under the mouse. */
  tileAt(mx: number, my: number): { x: number; y: number } {
    const g = this.cam.groundAt(mx, my);
    return { x: g.x / TILE, y: g.z / TILE };
  }

  /** Structure under the mouse: the footprint, or the building's body above it. */
  pickStructure(s: GameState, mx: number, my: number): Structure | null {
    const t = this.tileAt(mx, my);
    let best: Structure | null = null;
    for (const b of s.structures) {
      if (b.destroyed) continue;
      if (t.x >= b.x && t.x < b.x + b.w && t.y >= b.y && t.y < b.y + b.h) return b;
    }
    // Tall buildings: test the screen-space box between the footprint centre and the roof.
    const v = new THREE.Vector2();
    const p = new THREE.Vector3();
    for (const b of s.structures) {
      if (b.destroyed) continue;
      const sv = this.structures.get(b.id);
      const h = sv?.height ?? 3;
      p.set((b.x + b.w / 2) * TILE, h * 0.6, (b.y + b.h / 2) * TILE);
      this.cam.toScreen(p, v);
      const r = (Math.max(b.w, b.h) * TILE * 0.5) / this.cam.metresPerPx();
      if (Math.abs(v.x - mx) < r * 0.8 && Math.abs(v.y - my) < (h * 0.5) / this.cam.metresPerPx()) best = b;
    }
    return best;
  }

  /** Projected screen positions of units (for box selection). */
  screenOf(u: Unit, alpha: number): THREE.Vector2 {
    const p = new THREE.Vector3((u.px + (u.x - u.px) * alpha) * TILE, 0.8, (u.py + (u.y - u.py) * alpha) * TILE);
    return this.cam.toScreen(p);
  }

  /** Render a unit's bust into a data URL (portraits are rendered from the models, prompt.md §6). */
  portrait(u: Unit, size = 96): string {
    const v = new UnitView(u);
    v.root.position.set(0, 0, 0);
    v.root.rotation.y = Math.PI * 0.15;
    v.update({ ...u, px: 0, py: 0, x: 0, y: 0, facing: Math.PI / 2 - Math.PI * 0.15, state: 'idle' }, 1, 0.016, true);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#fff6e0', '#5a4a33', 2.2));
    const l = new THREE.DirectionalLight('#ffffff', 2);
    l.position.set(-2, 3, 3);
    scene.add(l, v.root);
    const h = v.barHeight - 0.35;
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    cam.position.set(0.15, h * 0.82, h * 1.1);
    cam.lookAt(0, h * 0.72, 0);
    const rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
    const prevTarget = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(rt);
    this.renderer.setClearColor('#2a2016', 1);
    this.renderer.clear();
    this.renderer.render(scene, cam);
    const px = new Uint8Array(size * size * 4);
    this.renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
    this.renderer.setRenderTarget(prevTarget);
    rt.dispose();
    v.dispose();
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    // Flip rows (GL origin is bottom-left) and convert linear → sRGB.
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const si = ((size - 1 - y) * size + x) * 4;
        const di = (y * size + x) * 4;
        for (let k = 0; k < 3; k++) img.data[di + k] = Math.round(Math.pow(px[si + k]! / 255, 1 / 2.2) * 255);
        img.data[di + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL();
  }

  dispose(): void {
    for (const v of this.units.values()) v.dispose();
    this.post.dispose();
    this.renderer.dispose();
  }
}
