import * as THREE from 'three';
import type { ProjectileKind } from '../data/types';
import type { Projectile } from '../sim/types';
import { TILE } from './camera';
import { COLORS } from './palette';

/**
 * Projectiles and small effects: arrows and bolts along their arc, stones and cannonballs,
 * dust puffs on deaths and impacts, collapse clouds when buildings fall.
 */
function projectileGeometry(kind: ProjectileKind): { geo: THREE.BufferGeometry; color: string } {
  switch (kind) {
    case 'arrow': {
      const g = new THREE.CylinderGeometry(0.025, 0.025, 0.9, 4);
      g.rotateX(Math.PI / 2);
      return { geo: g, color: '#3b2a1a' };
    }
    case 'javelin': {
      const g = new THREE.CylinderGeometry(0.03, 0.03, 1.3, 4);
      g.rotateX(Math.PI / 2);
      return { geo: g, color: '#5a4026' };
    }
    case 'bolt': {
      const g = new THREE.CylinderGeometry(0.05, 0.05, 1.4, 5);
      g.rotateX(Math.PI / 2);
      return { geo: g, color: '#2d2116' };
    }
    case 'axe': {
      const g = new THREE.BoxGeometry(0.35, 0.06, 0.25);
      return { geo: g, color: '#5d5d63' };
    }
    case 'stone':
      return { geo: new THREE.DodecahedronGeometry(0.35, 0), color: COLORS.stoneDark };
    case 'cannonball':
      return { geo: new THREE.SphereGeometry(0.2, 8, 6), color: '#1c1c1e' };
  }
}

export class ProjectileView {
  readonly root = new THREE.Group();
  private meshes = new Map<number, THREE.Mesh>();
  private geos = new Map<ProjectileKind, { geo: THREE.BufferGeometry; mat: THREE.Material }>();
  private pool: Map<ProjectileKind, THREE.Mesh[]> = new Map();

  private make(kind: ProjectileKind): THREE.Mesh {
    const free = this.pool.get(kind)?.pop();
    if (free) {
      free.visible = true;
      return free;
    }
    let g = this.geos.get(kind);
    if (!g) {
      const p = projectileGeometry(kind);
      g = { geo: p.geo, mat: new THREE.MeshLambertMaterial({ color: p.color }) };
      this.geos.set(kind, g);
    }
    const m = new THREE.Mesh(g.geo, g.mat);
    m.castShadow = kind === 'stone' || kind === 'cannonball';
    m.userData['kind'] = kind;
    this.root.add(m);
    return m;
  }

  sync(list: readonly Projectile[], alpha: number, time: number): void {
    const seen = new Set<number>();
    const prev = new THREE.Vector3();
    const cur = new THREE.Vector3();
    for (const p of list) {
      seen.add(p.id);
      let m = this.meshes.get(p.id);
      if (!m) {
        m = this.make(p.kind);
        this.meshes.set(p.id, m);
      }
      prev.set(p.px * TILE, p.pz * TILE, p.py * TILE);
      cur.set(p.x * TILE, p.z * TILE, p.y * TILE);
      m.position.lerpVectors(prev, cur, alpha);
      if (cur.distanceToSquared(prev) > 1e-6) m.lookAt(cur.clone().add(cur.clone().sub(prev)));
      if (p.kind === 'axe' || p.kind === 'stone') m.rotation.x = time * 14;
    }
    for (const [id, m] of this.meshes) {
      if (seen.has(id)) continue;
      m.visible = false;
      const kind = m.userData['kind'] as ProjectileKind;
      const pool = this.pool.get(kind) ?? [];
      pool.push(m);
      this.pool.set(kind, pool);
      this.meshes.delete(id);
    }
  }
}

interface Puff {
  sprite: THREE.Sprite;
  life: number;
  max: number;
  vx: number;
  vy: number;
  vz: number;
  grow: number;
}

function puffTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Effects {
  readonly root = new THREE.Group();
  private puffs: Puff[] = [];
  private free: THREE.Sprite[] = [];
  private readonly tex = puffTexture();

  private spawn(x: number, y: number, z: number, color: string, size: number, life: number, vx = 0, vy = 0.6, vz = 0, grow = 1.5): void {
    if (this.puffs.length > 400) return;
    let s = this.free.pop();
    if (!s) {
      s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false }));
      this.root.add(s);
    }
    s.visible = true;
    (s.material as THREE.SpriteMaterial).color.set(color);
    (s.material as THREE.SpriteMaterial).opacity = 0.8;
    s.position.set(x, y, z);
    s.scale.setScalar(size);
    this.puffs.push({ sprite: s, life, max: life, vx, vy, vz, grow });
  }

  /** Dust where a unit fell (tile coordinates). */
  death(tx: number, ty: number): void {
    for (let i = 0; i < 4; i++) this.spawn(tx * TILE + (Math.random() - 0.5), 0.3, ty * TILE + (Math.random() - 0.5), '#b9a888', 0.9, 0.9, (Math.random() - 0.5) * 0.6, 0.4, (Math.random() - 0.5) * 0.6);
  }

  hit(tx: number, ty: number, heavy: boolean): void {
    this.spawn(tx * TILE, 0.9, ty * TILE, heavy ? '#d9c7a0' : '#efe2c0', heavy ? 0.9 : 0.45, 0.35, 0, 0.8, 0, 2);
  }

  splash(tx: number, ty: number, radius: number): void {
    const r = radius * TILE;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      this.spawn(tx * TILE + Math.cos(a) * r * 0.4, 0.4, ty * TILE + Math.sin(a) * r * 0.4, '#a89474', 1.4, 1.0, Math.cos(a) * 1.5, 0.6, Math.sin(a) * 1.5, 2);
    }
  }

  collapse(tx: number, ty: number, w: number, h: number): void {
    const n = 10 + w * h * 5;
    for (let i = 0; i < n; i++) {
      this.spawn((tx + Math.random() * w) * TILE, 0.5 + Math.random() * 2, (ty + Math.random() * h) * TILE, '#9d8f7a', 2.2 + Math.random() * 1.5, 2.2, (Math.random() - 0.5) * 1.5, 0.8, (Math.random() - 0.5) * 1.5, 1.2);
    }
  }

  built(tx: number, ty: number, w: number, h: number): void {
    for (let i = 0; i < 6 + w * h; i++) this.spawn((tx + Math.random() * w) * TILE, 0.3, (ty + Math.random() * h) * TILE, '#c8b48a', 1.2, 0.8, 0, 0.5, 0, 1.5);
  }

  muzzle(x: number, y: number, z: number): void {
    this.spawn(x, y, z, '#ddd6c8', 1.6, 1.1, 0, 0.9, 0, 2);
  }

  update(dt: number): void {
    const keep: Puff[] = [];
    for (const p of this.puffs) {
      p.life -= dt;
      if (p.life <= 0) {
        p.sprite.visible = false;
        this.free.push(p.sprite);
        continue;
      }
      const s = p.sprite;
      s.position.x += p.vx * dt;
      s.position.y += p.vy * dt;
      s.position.z += p.vz * dt;
      s.scale.multiplyScalar(1 + p.grow * dt * 0.5);
      (s.material as THREE.SpriteMaterial).opacity = 0.8 * (p.life / p.max);
      keep.push(p);
    }
    this.puffs = keep;
  }
}
