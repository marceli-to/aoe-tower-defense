import type { AttackDef, DamageType, ProjectileKind, Side, TargetClass } from '../data/types';
import { aliveStructure, aliveUnit, damageStructure, damageUnit, distToStructure, structureCentre } from './combat';
import { forEachNear, type SpatialIndex } from './spatial';
import type { GameState, Projectile } from './types';

/**
 * Arrows, bolts, stones and cannonballs (after Heerschar's projectiles.ts). Homing shots always hit
 * (classic RTS arrows); ballistic stones land where the target was and splash; scorpion bolts fly
 * on in a line and hit everything on their way.
 */
export interface ShotSpec {
  kind: ProjectileKind;
  side: Side;
  source: number;
  x: number;
  y: number;
  z: number;
  damage: number;
  damageType: DamageType;
  bonus: AttackDef['bonus'];
  speed: number;
  splash: number;
  line: boolean;
  ballistic: boolean;
  range: number;
  target: number;
  targetKind: 'unit' | 'structure';
  tx: number;
  ty: number;
}

export function fire(s: GameState, spec: ShotSpec): void {
  let tx = spec.tx;
  let ty = spec.ty;
  let dirX = tx - spec.x;
  let dirY = ty - spec.y;
  const len = Math.hypot(dirX, dirY) || 1;
  dirX /= len;
  dirY /= len;
  if (spec.line) {
    // Bolts fly the full range.
    tx = spec.x + dirX * spec.range;
    ty = spec.y + dirY * spec.range;
  }
  const dist = Math.hypot(tx - spec.x, ty - spec.y);
  const p: Projectile = {
    id: s.nextId++,
    kind: spec.kind,
    side: spec.side,
    x: spec.x,
    y: spec.y,
    z: spec.z,
    px: spec.x,
    py: spec.y,
    pz: spec.z,
    sx: spec.x,
    sy: spec.y,
    sz: spec.z,
    tx,
    ty,
    target: spec.ballistic || spec.line ? 0 : spec.target,
    targetKind: spec.ballistic || spec.line ? null : spec.targetKind,
    speed: spec.speed,
    t: 0,
    duration: Math.max(0.15, dist / spec.speed),
    damage: spec.damage,
    damageType: spec.damageType,
    bonus: spec.bonus ?? {},
    splash: spec.splash,
    line: spec.line,
    dirX,
    dirY,
    hit: [],
    range: spec.range,
    source: spec.source,
  };
  s.projectiles.push(p);
  s.events.push({ kind: 'shot', projectile: spec.kind, x: spec.x, y: spec.y, source: spec.source });
}

/** Arc height in tiles for a flight of `d` tiles. */
function arc(kind: ProjectileKind, d: number): number {
  if (kind === 'stone') return Math.min(4, 0.5 + d * 0.35);
  if (kind === 'bolt' || kind === 'cannonball') return Math.min(0.6, d * 0.04);
  return Math.min(1.8, 0.2 + d * 0.12);
}

export function updateProjectiles(s: GameState, idx: SpatialIndex, dt: number): void {
  const keep: Projectile[] = [];
  for (const p of s.projectiles) {
    p.px = p.x;
    p.py = p.y;
    p.pz = p.z;
    // Homing shots follow their target's current position.
    if (p.target) {
      if (p.targetKind === 'unit') {
        const u = aliveUnit(s, p.target);
        if (u) {
          p.tx = u.x;
          p.ty = u.y;
        }
      } else {
        const b = aliveStructure(s, p.target);
        if (b) {
          const c = structureCentre(b);
          p.tx = c.x;
          p.ty = c.y;
        }
      }
    }
    p.t = Math.min(1, p.t + dt / p.duration);
    const t = p.t;
    p.x = p.sx + (p.tx - p.sx) * t;
    p.y = p.sy + (p.ty - p.sy) * t;
    const d = Math.hypot(p.tx - p.sx, p.ty - p.sy);
    p.z = p.sz * (1 - t) + 0.4 * t + arc(p.kind, d) * 4 * t * (1 - t);
    if (p.line) lineHits(s, idx, p);
    if (t < 1) {
      keep.push(p);
      continue;
    }
    land(s, idx, p);
  }
  s.projectiles = keep;
}

function bonusOf(p: Projectile): Partial<Record<TargetClass, number>> {
  return p.bonus;
}

function lineHits(s: GameState, idx: SpatialIndex, p: Projectile): void {
  const enemy: Side = p.side === 'def' ? 'att' : 'def';
  forEachNear(idx, p.x, p.y, 0.8, (u) => {
    if (u.side !== enemy || p.hit.includes(u.id)) return;
    if (Math.hypot(u.x - p.x, u.y - p.y) > u.radius + 0.25) return;
    p.hit.push(u.id);
    damageUnit(s, u, p.damage, p.damageType, bonusOf(p));
  });
}

function land(s: GameState, idx: SpatialIndex, p: Projectile): void {
  const enemy: Side = p.side === 'def' ? 'att' : 'def';
  if (p.line) return;
  if (p.splash > 0) {
    s.events.push({ kind: 'splash', x: p.x, y: p.y, radius: p.splash });
    forEachNear(idx, p.x, p.y, p.splash + 0.5, (u, dist) => {
      if (u.side !== enemy || dist > p.splash + u.radius) return;
      // Full damage in the middle, half at the rim.
      const f = 1 - 0.5 * Math.min(1, dist / p.splash);
      damageUnit(s, u, p.damage * f, p.damageType, bonusOf(p));
    });
    if (enemy === 'def') {
      for (const b of s.structures) {
        if (!b.destroyed && distToStructure(b, p.x, p.y) <= p.splash) damageStructure(s, b, p.damage, p.damageType, bonusOf(p));
      }
    }
    return;
  }
  if (p.targetKind === 'unit') {
    const u = aliveUnit(s, p.target);
    if (u) damageUnit(s, u, p.damage, p.damageType, bonusOf(p));
  } else if (p.targetKind === 'structure') {
    const b = aliveStructure(s, p.target);
    if (b) damageStructure(s, b, p.damage, p.damageType, bonusOf(p));
  }
}
