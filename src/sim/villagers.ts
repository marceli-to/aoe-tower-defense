import { BALANCE } from '../data/balance';
import { STRUCTURES } from '../data/structures';
import type { Resource } from '../data/types';
import { aliveStructure, distToStructure } from './combat';
import { followPath, goTo } from './movement';
import { walkable } from './map';
import { nearestUnit, type SpatialIndex } from './spatial';
import type { GameState, ResourceSite, Unit } from './types';
import { fight, setTarget } from './units';

/**
 * Villagers (plan §6): walk to a resource site, work until they carry a load, walk it to the Town
 * Center, repeat. Repairing restores a structure's hit points for a little of its build cost and
 * speeds up construction.
 */

/** Distance from a villager to where it works a site: mines and bushes block their tile, wood and farms are walked onto. */
export function siteDistance(site: ResourceSite, x: number, y: number): number {
  if (site.type === 'wood' && site.decor === undefined) return Math.hypot(site.x + 0.5 - x, site.y + 0.5 - y);
  if (site.type === 'farm') return Math.hypot(site.x - x, site.y - y);
  const dx = Math.max(site.x - x, 0, x - (site.x + 1));
  const dy = Math.max(site.y - y, 0, y - (site.y + 1));
  return Math.hypot(dx, dy);
}

/** Where to walk to work a site. */
export function siteStand(site: ResourceSite): { x: number; y: number } {
  if (site.type === 'farm') return { x: site.x, y: site.y };
  return { x: site.x + 0.5, y: site.y + 0.5 };
}

export function siteById(s: GameState, id: number): ResourceSite | undefined {
  return s.sites.find((x) => x.id === id);
}

/** Can a villager stand next to it? (Trees deep in the forest can't be reached until the outer ones fall.) */
export function siteOpen(s: GameState, site: ResourceSite): boolean {
  if (site.type === 'farm' || (site.type === 'wood' && site.decor === undefined)) return true;
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => walkable(s.grid, site.x + dx!, site.y + dy!));
}

export function nearestSite(s: GameState, resource: Resource, x: number, y: number, maxD: number): ResourceSite | null {
  let best: ResourceSite | null = null;
  let bestD = Infinity;
  for (const site of s.sites) {
    if (site.resource !== resource || site.amount <= 0 || !siteOpen(s, site)) continue;
    const d = Math.hypot(site.x - x, site.y - y);
    if (d < bestD && d <= maxD) {
      best = site;
      bestD = d;
    }
  }
  return best;
}

const REACH = 0.55;

export function villagerThink(s: GameState, idx: SpatialIndex, u: Unit, dt: number): void {
  // Hit while working: strike back at whoever is right there (the job resumes afterwards).
  if (u.hurtAgo < 0.3 && !u.targetKind) {
    const foe = nearestUnit(idx, u.x, u.y, 1.2, 'att');
    if (foe) setTarget(u, foe.id, 'unit');
  }
  if (u.ordered && u.targetKind === null) {
    u.state = 'move';
    if (followPath(s, u, dt, 0.1)) {
      u.ordered = false;
      u.state = 'idle';
    }
    return;
  }
  if (u.targetKind) {
    if (fight(s, u, dt, true) !== 'none') return;
    u.ordered = false;
    u.path = [];
  }
  const job = u.job;
  if (!job) {
    u.state = 'idle';
    return;
  }
  if (job.kind === 'repair') return repair(s, u, dt, job.structure);
  gather(s, u, dt, job.site);
}

function gather(s: GameState, u: Unit, dt: number, siteId: number): void {
  let site = siteById(s, siteId);
  const tc = aliveStructure(s, s.tcId);
  if (!tc) {
    u.state = 'idle';
    return;
  }
  const full = u.carrying >= BALANCE.carry;
  const empty = !site || site.amount <= 0;
  if (u.state === 'return' || full || (empty && u.carrying > 0)) {
    u.state = 'return';
    if (distToStructure(tc, u.x, u.y) - u.radius <= REACH) {
      if (u.carryType && u.carrying > 0) {
        const amount = Math.floor(u.carrying);
        s.resources[u.carryType] += amount;
        s.stats.gathered[u.carryType] += amount;
        s.events.push({ kind: 'deposit', resource: u.carryType, amount });
      }
      u.carrying = 0;
      u.path = [];
      u.state = 'gather';
      return;
    }
    const c = { x: tc.x + tc.w / 2, y: tc.y + tc.h / 2 };
    if (u.repathIn <= 0 && (u.path.length === 0 || u.pathIndex >= u.path.length || Math.hypot(u.goalX - c.x, u.goalY - c.y) > 0.1)) goTo(s, u, c.x, c.y);
    followPath(s, u, dt, 0.05);
    return;
  }
  if (empty) {
    // Move on to the next site of the same kind nearby, or stand idle.
    const next = site ? nearestSite(s, site.resource, site.x, site.y, 12) : null;
    if (!next) {
      u.job = null;
      u.state = 'idle';
      return;
    }
    u.job = { kind: 'gather', site: next.id };
    site = next;
  }
  if (!site) return;
  if (siteDistance(site, u.x, u.y) - u.radius <= REACH) {
    u.state = 'gather';
    u.path = [];
    u.facing = Math.atan2(site.y + 0.5 - u.y, site.x + 0.5 - u.x);
    if (u.carryType !== site.resource) {
      u.carrying = 0;
      u.carryType = site.resource;
    }
    const take = Math.min(BALANCE.gatherRate[site.resource] * dt, site.amount, BALANCE.carry - u.carrying);
    u.carrying += take;
    site.amount -= take;
    u.workTimer += dt;
    if (site.amount <= 0.001) {
      site.amount = 0;
      if (site.decor !== undefined) fellTree(s, site);
    }
    return;
  }
  u.state = 'move';
  const at = siteStand(site);
  if (u.repathIn <= 0 && (u.path.length === 0 || u.pathIndex >= u.path.length || Math.hypot(u.goalX - at.x, u.goalY - at.y) > 0.1)) {
    // A site that cannot be reached is given up (the villager goes idle for new orders).
    if (!goTo(s, u, at.x, at.y)) {
      u.job = null;
      u.state = 'idle';
      return;
    }
  }
  followPath(s, u, dt, 0.05);
}

function repair(s: GameState, u: Unit, dt: number, id: number): void {
  const b = aliveStructure(s, id);
  if (!b || (b.built >= 1 && b.hp >= b.maxHp && !b.upgrading)) {
    u.job = null;
    u.state = 'idle';
    return;
  }
  if (distToStructure(b, u.x, u.y) - u.radius <= REACH) {
    u.state = 'repair';
    u.path = [];
    u.facing = Math.atan2(b.y + b.h / 2 - u.y, b.x + b.w / 2 - u.x);
    if (b.built < 1) {
      // Helping hands: each villager adds the base build speed again.
      b.built = Math.min(1, b.built + dt / Math.max(1, b.buildTime));
      b.hp = Math.min(b.maxHp, b.hp + (b.maxHp * 0.9 * dt) / Math.max(1, b.buildTime));
      return;
    }
    const hp = Math.min(BALANCE.repairRate * dt, b.maxHp - b.hp);
    // Repairs cost a share of the structure's main resource.
    const cost = STRUCTURES[b.type].cost;
    const res = (['stone', 'wood', 'gold', 'food'] as Resource[]).find((r) => (cost[r] ?? 0) > 0);
    const price = res ? (hp * BALANCE.repairCostPerHp * (cost[res] ?? 0)) / Math.max(1, STRUCTURES[b.type].hp) : 0;
    if (res && s.resources[res] < price) {
      u.state = 'idle';
      return;
    }
    if (res) s.resources[res] -= price;
    b.hp += hp;
    return;
  }
  u.state = 'move';
  const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  if (u.repathIn <= 0 && (u.path.length === 0 || u.pathIndex >= u.path.length || Math.hypot(u.goalX - c.x, u.goalY - c.y) > 0.1)) goTo(s, u, c.x, c.y);
  followPath(s, u, dt, 0.05);
}

/** A tree is used up: it falls, its tile opens up, and the view takes the tree away. */
function fellTree(s: GameState, site: ResourceSite): void {
  s.grid.staticBlock[site.y * s.grid.w + site.x] = 0;
  s.gridVersion++;
  s.events.push({ kind: 'treeFelled', decor: site.decor!, x: site.x, y: site.y });
}
