import { BALANCE } from '../data/balance';
import { AGES, TECHS } from '../data/progression';
import { STRUCTURES } from '../data/structures';
import { UNITS } from '../data/units';
import type { Cost, StructureId } from '../data/types';
import { aliveUnit, damageUnit, distToStructure, structureCentre } from './combat';
import { nearestWalkable, occupy } from './map';
import { goTo } from './movement';
import { fire } from './projectiles';
import { forEachNear, type SpatialIndex } from './spatial';
import { clearStatCache, structureStats } from './stats';
import type { GameState, Structure, Unit } from './types';
import { spawnUnit } from './units';

/**
 * Towers and buildings: construction, tower upgrades, shooting, training and research.
 */

export function addStructure(s: GameState, type: StructureId, x: number, y: number, built: number, spent: Cost): Structure {
  const def = STRUCTURES[type];
  const st = structureStats(s, type);
  const b: Structure = {
    id: s.nextId++,
    type,
    side: 'def',
    x,
    y,
    w: def.size[0],
    h: def.size[1],
    hp: built >= 1 ? st.hp : Math.max(1, st.hp * 0.1),
    maxHp: st.hp,
    built,
    buildTime: def.buildTime,
    upgrading: null,
    cooldown: 0,
    swing: -1,
    target: 0,
    facing: Math.PI * 0.25,
    queue: [],
    research: null,
    rallyX: -1,
    rallyY: -1,
    food: def.food ?? 0,
    spent,
    destroyed: false,
    deadFor: 0,
    hurtAgo: 99,
  };
  s.structures.push(b);
  // Farms are walked on: they mark their tiles with a negative id (not blocking, but not buildable).
  occupy(s.grid, x, y, b.w, b.h, def.kind === 'farm' ? -b.id : b.id);
  s.gridVersion++;
  if (def.kind === 'farm') {
    s.sites.push({ id: s.nextId++, type: 'farm', resource: 'food', x: x + b.w / 2, y: y + b.h / 2, amount: def.food ?? 0, structure: b.id });
  }
  return b;
}

/** Army population: living defender units that are not villagers. */
export function armyPop(s: GameState): number {
  let n = 0;
  for (const u of s.units) if (u.side === 'def' && u.state !== 'dead' && u.cls !== 'villager') n += UNITS[u.type].pop;
  return n;
}

export function villagerCount(s: GameState): number {
  let n = 0;
  for (const u of s.units) if (u.side === 'def' && u.state !== 'dead' && u.cls === 'villager') n++;
  return n;
}

export function popCap(s: GameState): number {
  return AGES[s.def.age]!.popCap;
}

/** Muzzle height of a structure's shots, in tiles (for the projectile arc). */
function muzzleHeight(b: Structure): number {
  const def = STRUCTURES[b.type];
  if (def.kind === 'tc') return 2;
  if (b.type === 'castle') return 3;
  return b.type === 'pike_garrison' ? 0.6 : 2.4;
}

function towerShoot(s: GameState, idx: SpatialIndex, b: Structure, dt: number): void {
  const def = STRUCTURES[b.type];
  const a = def.attack;
  if (!a || b.built < 1 || b.upgrading) return;
  const st = structureStats(s, b.type);
  if (b.cooldown > 0) b.cooldown -= dt;
  const c = structureCentre(b);
  const reachOf = (u: Unit): number => distToStructure(b, u.x, u.y) - u.radius;
  if (a.aura) {
    if (b.cooldown > 0) return;
    let hitAny = false;
    forEachNear(idx, c.x, c.y, st.range + Math.max(b.w, b.h), (u) => {
      if (u.side !== 'att' || reachOf(u) > st.range) return;
      damageUnit(s, u, st.attack, a.type, a.bonus);
      hitAny = true;
    });
    if (hitAny) {
      b.cooldown = st.reload;
      s.events.push({ kind: 'swing', unit: -b.id });
    }
    return;
  }
  // Keep the target while it is in range; otherwise take the nearest attacker in range.
  let t = b.target ? aliveUnit(s, b.target) : null;
  if (t && (reachOf(t) > st.range || (st.minRange > 0 && reachOf(t) < st.minRange))) t = null;
  if (!t && (s.tick + b.id) % 4 === 0) {
    let bestD = Infinity;
    forEachNear(idx, c.x, c.y, st.range + Math.max(b.w, b.h), (u) => {
      if (u.side !== 'att') return;
      const d = reachOf(u);
      if (d > st.range || (st.minRange > 0 && d < st.minRange) || d >= bestD) return;
      bestD = d;
      t = u;
    });
  }
  b.target = t ? t.id : 0;
  if (!t || b.cooldown > 0) return;
  const target: Unit = t;
  b.facing = Math.atan2(target.y - c.y, target.x - c.x);
  b.cooldown = st.reload;
  fire(s, {
    kind: a.projectile ?? 'arrow',
    side: 'def',
    source: -b.id,
    x: c.x,
    y: c.y,
    z: muzzleHeight(b),
    damage: st.attack,
    damageType: a.type,
    bonus: a.bonus,
    speed: a.projectileSpeed ?? 10,
    splash: st.splash,
    line: !!a.line,
    ballistic: !!a.ballistic,
    range: st.range + Math.max(b.w, b.h) / 2,
    target: target.id,
    targetKind: 'unit',
    tx: target.x,
    ty: target.y,
  });
}

function spawnTrained(s: GameState, b: Structure, unitId: Structure['queue'][number]['unit']): void {
  const c = structureCentre(b);
  const toward = b.rallyX >= 0 ? { x: b.rallyX, y: b.rallyY } : { x: c.x, y: b.y + b.h + 0.5 };
  // Step out of the side facing the rally point.
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  const len = Math.hypot(dx, dy) || 1;
  const ex = c.x + (dx / len) * (b.w / 2 + 0.6);
  const ey = c.y + (dy / len) * (b.h / 2 + 0.6);
  const at = nearestWalkable(s.grid, ex, ey, 5) ?? { x: ex, y: ey };
  const u = spawnUnit(s, unitId, 'def', at.x, at.y);
  s.events.push({ kind: 'trained', unit: u.id, type: unitId });
  if (b.rallyX >= 0) {
    // Villagers rallied onto a resource go to work there.
    const site = u.cls === 'villager' ? s.sites.find((x) => x.amount > 0 && Math.hypot(x.x + 0.5 - b.rallyX, x.y + 0.5 - b.rallyY) < 1.2) : undefined;
    if (site) {
      u.job = { kind: 'gather', site: site.id };
    } else {
      u.ordered = true;
      goTo(s, u, b.rallyX, b.rallyY);
      u.homeX = b.rallyX;
      u.homeY = b.rallyY;
    }
  }
}

function train(s: GameState, b: Structure, dt: number): void {
  const item = b.queue[0];
  if (!item || b.built < 1) return;
  if (b.id === s.tcId && s.ageUp) return;
  if (item.progress < item.time) {
    item.progress = Math.min(item.time, item.progress + dt);
    return;
  }
  // Done: wait for population room.
  const villager = UNITS[item.unit].class === 'villager';
  if (villager ? villagerCount(s) >= BALANCE.villagerCap : armyPop(s) + UNITS[item.unit].pop > popCap(s)) return;
  b.queue.shift();
  spawnTrained(s, b, item.unit);
}

function research(s: GameState, b: Structure, dt: number): void {
  const r = b.research;
  if (!r || b.built < 1) return;
  r.progress += dt;
  if (r.progress < r.time) return;
  b.research = null;
  if (!s.def.techs.includes(r.tech)) s.def.techs.push(r.tech);
  refreshStats(s);
  s.events.push({ kind: 'researched', tech: r.tech });
}

/** After a tech or age change: recompute cached stats and give structures their new max HP. */
export function refreshStats(s: GameState): void {
  clearStatCache(s);
  for (const b of s.structures) {
    if (b.destroyed) continue;
    const max = structureStats(s, b.type).hp;
    if (max !== b.maxHp) {
      b.hp += max - b.maxHp;
      b.maxHp = max;
    }
  }
}

export function updateStructures(s: GameState, idx: SpatialIndex, dt: number): void {
  for (const b of s.structures) {
    if (b.destroyed) {
      b.deadFor += dt;
      continue;
    }
    b.hurtAgo += dt;
    if (b.built < 1) {
      const before = b.built;
      b.built = Math.min(1, b.built + dt / Math.max(0.1, b.buildTime));
      b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.9 * (b.built - before));
      if (b.built >= 1) {
        s.stats.structuresBuilt++;
        s.events.push({ kind: 'built', structure: b.id, type: b.type });
      }
      continue;
    }
    if (b.upgrading) {
      b.upgrading.progress += dt;
      if (b.upgrading.progress >= b.upgrading.time) {
        const to = b.upgrading.to;
        b.upgrading = null;
        b.type = to;
        const max = structureStats(s, to).hp;
        b.hp += max - b.maxHp;
        b.maxHp = max;
        b.cooldown = 0;
        s.events.push({ kind: 'built', structure: b.id, type: to });
      }
      continue;
    }
    towerShoot(s, idx, b, dt);
    train(s, b, dt);
    research(s, b, dt);
  }
  // Exhausted farms go fallow and disappear.
  for (const site of s.sites) {
    if (site.type !== 'farm' || site.amount > 0) continue;
    const farm = s.structures.find((b) => b.id === site.structure && !b.destroyed);
    if (farm) {
      farm.destroyed = true;
      occupy(s.grid, farm.x, farm.y, farm.w, farm.h, 0);
      s.gridVersion++;
      s.events.push({ kind: 'destroyed', structure: farm.id, type: farm.type, x: farm.x, y: farm.y, w: farm.w, h: farm.h });
    }
  }
  if (s.tick % 20 === 0) {
    s.structures = s.structures.filter((b) => !b.destroyed || b.deadFor < 1);
    s.sites = s.sites.filter((x) => x.type !== 'farm' || x.amount > 0);
  }
}

export function techAvailable(s: GameState, tech: keyof typeof TECHS): boolean {
  const t = TECHS[tech];
  return !s.def.techs.includes(tech) && t.age <= s.def.age && (!t.requires || s.def.techs.includes(t.requires));
}
